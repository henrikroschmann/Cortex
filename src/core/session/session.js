"use strict";

/**
 * session.js — Public API for engineering workflow sessions.
 * Composes session-state, session-events, session-lifecycle, memory-store,
 * task-graph-builder, task-sequencer, execution-context, and policy-engine.
 * Only changes when the high-level session orchestration contract changes.
 */

import { randomUUID }         from "node:crypto";
import { join, resolve }      from "node:path";
import { buildTaskEnvelope, getSkillWithContext } from "../task-orchestrator.js";
import { buildPolicy, evaluateNodePolicy }        from "../policy-engine.js";
import { normalizeVerificationResult } from "../verification.js";
import { SESSION_STATUSES, NODE_STATUSES }        from "../workflow-constants.js";
import { writeSessionState, readSessionState, getSessionDir, hydrateSessionPaths, listSessionIds } from "./session-state.js";
import { appendEvent, readSessionEvents }         from "./session-events.js";
import { initializeSession }                      from "./session-lifecycle.js";
import { ensureRepoMemory, ensureSessionMemory, appendSessionMemory, listMemoryEntries, promoteCase } from "../memory/memory-store.js";
import { buildTaskGraph }                         from "../tasks/task-graph-builder.js";
import { getNextActionableNode, hasActionableNodes, resolveRepairFlow, reactivateVerifyAfterRepair } from "../tasks/task-sequencer.js";
import { buildExecutionPacket }                   from "../tasks/execution-context.js";
import { mergeNodeResult }                        from "../tasks/task-state.js";
import { getExecutionAdapter }                    from "../adapters/adapter-registry.js";
import { loadContext }                            from "../../mcp-server/load-context.js";
import {
    logHistoryContextArtifacts,
    logSessionAdvance,
    logSessionApprovalRequest,
    logSessionCreated,
    logSessionDecision,
    logSessionMemoryUpdate,
    logSessionNodeResult,
    logSessionResumed,
} from "./session-history.js";

function brainDirFor(repoPath) {
    return join(resolve(repoPath), ".flexus");
}

function readSession(repoPath, sessionId) {
    const brainDir   = brainDirFor(repoPath);
    const sessionDir = getSessionDir(brainDir, sessionId);
    return hydrateSessionPaths(readSessionState(sessionDir));
}

function saveSession(session) {
    writeSessionState(session.sessionDir, session);
    return hydrateSessionPaths(session);
}

function finalizeCompletedSession(session, sessionId, options) {
    if (session.status === SESSION_STATUSES.COMPLETED) {
        return false;
    }

    session.status = SESSION_STATUSES.COMPLETED;
    session.phase  = "completed";
    saveSession(session);
    appendEvent(session.sessionDir, "session_completed", { sessionId });
    promoteCase(session.brainDir, session);
    logSessionNodeResult({
        session,
        node: { id: "session", type: "completed", status: NODE_STATUSES.COMPLETED },
        result: { sessionId, status: session.status, phase: session.phase },
        eventType: "session_completed",
    }, options);
    return true;
}

function handleAdvanceApprovalRequired(session, liveNode, policyCheck, options) {
    const approval = {
        id: randomUUID(),
        requestedBy: "policy-engine",
        reason: policyCheck.reasons[0] ?? "Approval required.",
        status: "pending",
        requestedAtUtc: new Date().toISOString(),
    };

    session.approvals.push(approval);
    session.status   = SESSION_STATUSES.BLOCKED;
    liveNode.result  = { approvalId: approval.id, decision: "pending" };
    saveSession(session);
    appendEvent(session.sessionDir, "approval_required", { nodeId: liveNode.id, riskLevel: policyCheck.riskLevel, approvalId: approval.id });
    logSessionApprovalRequest({
        session,
        node: liveNode,
        approval,
        source: "policy",
        metadata: { riskLevel: policyCheck.riskLevel, reasons: policyCheck.reasons },
    }, options);
}

function handleAdvanceStarted(session, liveNode, context, options) {
    saveSession(session);
    appendEvent(session.sessionDir, "node_started", { nodeId: liveNode.id, nodeType: liveNode.type });
    logSessionAdvance({ session, node: liveNode, context }, options);
}

function persistResultMemory(session, node, result, options) {
    const memoryKeys = ["discoveries", "assumptions", "blockers", "decisions"];
    if (!result.memory) return;

    memoryKeys.forEach(key => {
        if (!Array.isArray(result.memory[key])) return;

        result.memory[key].forEach(item => appendSessionMemory(session.sessionDir, key, item));
        logSessionMemoryUpdate({ session, key, items: result.memory[key], node }, options);
    });
}

function applyVerificationNodeResult(session, node, nodeId, result) {
    const verificationResult = normalizeVerificationResult(result, result.profile);
    mergeNodeResult(node, verificationResult, verificationResult.success ? NODE_STATUSES.COMPLETED : NODE_STATUSES.FAILED);
    appendEvent(
        session.sessionDir,
        verificationResult.success ? "validation_passed" : "validation_failed",
        { nodeId, classification: verificationResult.classification, profile: verificationResult.profile },
    );
    resolveRepairFlow(session.taskGraph.nodes, verificationResult.success);
    session.validationSummary.push(verificationResult);
}

function applyApprovalNodeResult(session, node, result) {
    const approved = result.decision === "approved";
    mergeNodeResult(node, result, approved ? NODE_STATUSES.COMPLETED : NODE_STATUSES.BLOCKED);
    session.approvals.push({ nodeId: node.id, decision: result.decision ?? "pending", recordedAtUtc: new Date().toISOString(), reason: result.reason ?? "" });
    session.status = approved ? SESSION_STATUSES.RUNNING : SESSION_STATUSES.BLOCKED;
}

function applyStandardNodeResult(session, node, result) {
    const statusMap = { completed: NODE_STATUSES.COMPLETED, failed: NODE_STATUSES.FAILED, blocked: NODE_STATUSES.BLOCKED };
    mergeNodeResult(node, result, statusMap[result.status] ?? NODE_STATUSES.COMPLETED);
    if (result.status === "blocked") session.status = SESSION_STATUSES.BLOCKED;
    if (result.status === "failed")  session.status = SESSION_STATUSES.FAILED;
}

function applyNodeResult(session, node, nodeId, result) {
    if (node.type === "run_verification") {
        applyVerificationNodeResult(session, node, nodeId, result);
        return;
    }

    if (node.type === "request_approval") {
        applyApprovalNodeResult(session, node, result);
        return;
    }

    applyStandardNodeResult(session, node, result);
}

function finalizeSessionAfterNodeResult(session, node) {
    if (node.type === "repair_failure" && node.status === NODE_STATUSES.COMPLETED) {
        reactivateVerifyAfterRepair(session.taskGraph.nodes);
    }

    if (node.id === "review" && node.status === NODE_STATUSES.COMPLETED) {
        session.status = SESSION_STATUSES.COMPLETED;
        session.phase  = "completed";
        promoteCase(session.brainDir, session);
        return;
    }

    if (!hasActionableNodes(session.taskGraph) && session.status === SESSION_STATUSES.RUNNING) {
        session.status = SESSION_STATUSES.COMPLETED;
        session.phase  = "completed";
    }
}

// ── Public API ────────────────────────────────────────────────────────────────

async function createSession({ objective, repoPath = ".", mode = "run", adapterId = "generic_mcp_agent" }, options = {}) {
    const taskEnvelope = await buildTaskEnvelope({ task: objective, repoPath, mode }, options);
    const policy       = buildPolicy({ repoPath: taskEnvelope.repoPath, objective, mode });
    const brainDir     = brainDirFor(taskEnvelope.repoPath);
    const taskGraph    = buildTaskGraph({ objective, mode, tier: taskEnvelope.tier, suggestedSkill: taskEnvelope.suggestedSkill, requiresApproval: policy.requiresApprovalForMutations });
    const execAdapter  = getExecutionAdapter(adapterId);
    const skillBrief   = taskEnvelope.suggestedSkill
        ? await getSkillWithContext({ skillName: taskEnvelope.suggestedSkill.id, task: objective, repoPath: taskEnvelope.repoPath, mode })
        : null;

    const session = initializeSession({
        objective, mode,
        repoPath:           taskEnvelope.repoPath,
        brainDir,
        adapterId,
        policy,
        taskGraph,
        selectedTier:        taskEnvelope.tier,
        selectedArtifacts:   taskEnvelope.artifacts,
        selectedSkill:       taskEnvelope.suggestedSkill,
        skillExecutionBrief: skillBrief,
        executionAdapter:    execAdapter,
        repoSnapshot:        { commit: taskEnvelope.manifest?.commit, branch: taskEnvelope.manifest?.branch },
    });

    const sessionDir = getSessionDir(brainDir, session.id);
    ensureRepoMemory(brainDir);
    ensureSessionMemory(sessionDir);
    writeSessionState(sessionDir, session);
    appendEvent(sessionDir, "session_created", { objective, mode, selectedTier: session.selectedTier, selectedSkill: session.selectedSkill?.id ?? null, adapterId });
    logSessionCreated({
        session,
        objective,
        mode,
        adapterId,
        taskEnvelope,
    }, options);

    return hydrateSessionPaths(session);
}

function getSession({ sessionId, repoPath = "." }) {
    return readSession(repoPath, sessionId);
}

function listSessions({ repoPath = "." }) {
    const brainDir = brainDirFor(repoPath);
    return listSessionIds(brainDir).map(id => {
        const s = readSession(repoPath, id);
        return { id: s.id, status: s.status, phase: s.phase, mode: s.mode, objective: s.objective, createdAtUtc: s.createdAtUtc, updatedAtUtc: s.updatedAtUtc };
    });
}

async function advanceSession({ sessionId, repoPath = "." }, options = {}) {
    const session = readSession(repoPath, sessionId);
    if (session.status === SESSION_STATUSES.BLOCKED) {
        return { session, nextNode: null, executionPacket: null, blocked: true };
    }

    const node = getNextActionableNode(session);
    if (!node) {
        finalizeCompletedSession(session, sessionId, options);
        return { session, nextNode: null, executionPacket: null };
    }

    const liveNode     = session.taskGraph.nodes.find(n => n.id === node.id);
    liveNode.status    = NODE_STATUSES.IN_PROGRESS;
    session.phase      = liveNode.type;
    const context      = await Promise.resolve((options.loadContext || loadContext)(session.selectedTier, session.repoPath));
    const policyCheck  = evaluateNodePolicy(session, liveNode);
    const packet       = buildExecutionPacket({ session, node: liveNode, context, validationProfile: "repo_default" });
    logHistoryContextArtifacts({ session, context }, options);

    if (policyCheck.requiresApproval) {
        handleAdvanceApprovalRequired(session, liveNode, policyCheck, options);
    } else {
        handleAdvanceStarted(session, liveNode, context, options);
    }

    return { session: readSession(repoPath, sessionId), nextNode: liveNode, executionPacket: packet };
}

function resumeSession({ sessionId, repoPath = "." }, options = {}) {
    const session = readSession(repoPath, sessionId);
    if (session.status === SESSION_STATUSES.BLOCKED) {
        session.status = SESSION_STATUSES.RUNNING;
        saveSession(session);
        appendEvent(session.sessionDir, "session_resumed", { sessionId });
        logSessionResumed({ session }, options);
    }
    return readSession(repoPath, sessionId);
}

function submitNodeResult({ sessionId, repoPath = ".", nodeId, result = {} }, options = {}) {
    const session = readSession(repoPath, sessionId);
    const node    = session.taskGraph.nodes.find(n => n.id === nodeId);
    if (!node) throw new Error(`Unknown node "${nodeId}" for session ${sessionId}.`);

    persistResultMemory(session, node, result, options);
    applyNodeResult(session, node, nodeId, result);
    finalizeSessionAfterNodeResult(session, node);

    saveSession(session);
    appendEvent(session.sessionDir, "node_result_submitted", { nodeId, nodeType: node.type, status: node.status });
    logSessionNodeResult({ session, node, result, eventType: "node_result_submitted" }, options);
    return readSession(repoPath, sessionId);
}

function runVerification({ sessionId, repoPath = ".", profile = "repo_default", result = {} }, options = {}) {
    return submitNodeResult({ sessionId, repoPath, nodeId: "verify", result: { ...result, profile } }, options);
}

function requestApproval({ sessionId, repoPath = ".", reason, requestedBy = "flexus", metadata = {} }, options = {}) {
    const session  = readSession(repoPath, sessionId);
    const approval = { id: randomUUID(), requestedBy, reason, metadata, status: "pending", requestedAtUtc: new Date().toISOString() };
    session.approvals.push(approval);
    session.status = SESSION_STATUSES.BLOCKED;
    saveSession(session);
    appendEvent(session.sessionDir, "approval_requested", approval);
    logSessionApprovalRequest({ session, approval, source: "explicit", metadata }, options);
    return approval;
}

function recordUserDecision({ sessionId, repoPath = ".", approvalId, decision, reason = "" }, options = {}) {
    const session  = readSession(repoPath, sessionId);
    const approval = session.approvals.find(a => a.id === approvalId);
    if (!approval) throw new Error(`Unknown approval "${approvalId}" for session ${sessionId}.`);

    approval.status = decision;
    approval.reason = reason;
    approval.recordedAtUtc = new Date().toISOString();
    session.decisions.push({ approvalId, decision, reason, recordedAtUtc: new Date().toISOString() });

    const approvalNode = session.taskGraph.nodes.find(n => n.type === "request_approval");
    if (approvalNode) {
        approvalNode.status = decision === "approved" ? NODE_STATUSES.COMPLETED : NODE_STATUSES.BLOCKED;
        approvalNode.result = { approvalId, decision, reason, recordedAtUtc: new Date().toISOString() };
    }

    session.status = decision === "approved" ? SESSION_STATUSES.RUNNING : SESSION_STATUSES.BLOCKED;
    saveSession(session);
    appendEvent(session.sessionDir, "approval_resolved", { approvalId, decision, reason });
    logSessionDecision({ session, approval, decision, reason }, options);
    return readSession(repoPath, sessionId);
}

function listSessionEvents({ sessionId, repoPath = "." }) {
    const session = readSession(repoPath, sessionId);
    return readSessionEvents(session.sessionDir);
}

function listSessionMemory({ sessionId, repoPath = "." }) {
    const session = readSession(repoPath, sessionId);
    return listMemoryEntries({ brainDir: session.brainDir, sessionDir: session.sessionDir });
}

export {
    advanceSession,
    createSession,
    getSession,
    listSessions,
    listSessionEvents,
    listSessionMemory,
    recordUserDecision,
    requestApproval,
    resumeSession,
    runVerification,
    submitNodeResult,
};
