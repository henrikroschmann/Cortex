"use strict";

import { createHistoryStore, isHistoryFeatureEnabled } from "../history-store.js";
import { NODE_STATUSES, SESSION_STATUSES } from "../workflow-constants.js";

function withHistoryStore(session, options, callback) {
    const repoPath = session?.repoPath || ".";
    const sessionId = session?.id;
    const historyStoreOptions = options?.historyStoreOptions;

    if (!sessionId) return;

    const historyStoreConfig = {
        enabled: isHistoryFeatureEnabled(),
        repoPath,
        sessionId,
    };

    if (historyStoreOptions) {
        Object.assign(historyStoreConfig, historyStoreOptions);
    }

    const historyStore = createHistoryStore(historyStoreConfig);

    const initStatus = historyStore.init();
    if (!initStatus.enabled) {
        return;
    }

    try {
        historyStore.startSession({ branch: session?.repoSnapshot?.branch || null });
        return callback(historyStore);
    } finally {
        historyStore.close({ stopSession: false });
    }
}

function recordArtifactVersions(historyStore, session, artifacts = []) {
    const commit = session?.repoSnapshot?.commit;
    if (!commit || !Array.isArray(artifacts)) return;

    artifacts.forEach(artifact => {
        if (!artifact?.key) return;

        historyStore.recordArtifactVersion({
            commit,
            branch: session?.repoSnapshot?.branch || null,
            artifactKey: artifact.key,
            artifactPath: artifact.path || null,
            artifactSizeBytes: artifact.sizeBytes,
        });
    });
}

function updateSessionStatus(historyStore, session) {
    if (!session?.status) return;

    const normalizedStatus = [
        SESSION_STATUSES.COMPLETED,
        SESSION_STATUSES.FAILED,
        SESSION_STATUSES.BLOCKED,
    ].includes(session.status)
        ? session.status
        : "active";

    historyStore.setSessionStatus(normalizedStatus);
}

function logSessionCreated({ session, objective, mode, adapterId, taskEnvelope }, options = {}) {
    withHistoryStore(session, options, historyStore => {
        historyStore.logTask({
            taskText: objective,
            mode,
            selectedTier: session.selectedTier,
            suggestedSkillId: session.selectedSkill?.id || null,
            intentSummary: taskEnvelope?.intentSummary || objective,
            status: "session_created",
        });

        historyStore.logDecision({
            decisionType: "session_created",
            queryText: objective,
            rationale: "Workflow session created.",
            resultJson: {
                adapterId,
                mode,
                selectedTier: session.selectedTier,
                selectedSkill: session.selectedSkill?.id || null,
            },
        });

        recordArtifactVersions(historyStore, session, taskEnvelope?.artifacts);
        updateSessionStatus(historyStore, session);
    });
}

function logHistoryContextArtifacts({ session, context }, options = {}) {
    withHistoryStore(session, options, historyStore => {
        context?.artifacts?.forEach(artifact => {
            historyStore.logContextAccess({
                artifactKey: artifact.key,
                artifactPath: artifact.path,
                bytesAccessed: artifact.sizeBytes,
                estimatedTokens: artifact.estimatedTokens,
                truncated: typeof artifact.content === "string" && artifact.content.includes("[truncated at"),
            });
        });

        recordArtifactVersions(historyStore, session, context?.artifacts);
        updateSessionStatus(historyStore, session);
    });
}

function logSessionAdvance({ session, node, context }, options = {}) {
    withHistoryStore(session, options, historyStore => {
        historyStore.logDecision({
            decisionType: "node_started",
            queryText: session.objective,
            rationale: `Node ${node.id} started.`,
            resultJson: {
                nodeId: node.id,
                nodeType: node.type,
                phase: session.phase,
                contextTier: context?.tier || session.selectedTier,
                totalEstimatedTokens: context?.totalEstimatedTokens || null,
            },
        });
        updateSessionStatus(historyStore, session);
    });
}

function logSessionApprovalRequest({ session, node = null, approval, source, metadata = {} }, options = {}) {
    withHistoryStore(session, options, historyStore => {
        historyStore.logDecision({
            decisionType: "approval_requested",
            queryText: session.objective,
            rationale: approval?.reason || "Approval requested.",
            resultJson: {
                approvalId: approval?.id || null,
                source,
                nodeId: node?.id || null,
                nodeType: node?.type || null,
                requestedBy: approval?.requestedBy || null,
                metadata,
            },
        });
        updateSessionStatus(historyStore, session);
    });
}

function logSessionResumed({ session }, options = {}) {
    withHistoryStore(session, options, historyStore => {
        historyStore.logDecision({
            decisionType: "session_resumed",
            queryText: session.objective,
            rationale: "Blocked session resumed.",
            resultJson: { status: session.status, phase: session.phase },
        });
        updateSessionStatus(historyStore, session);
    });
}

function logSessionMemoryUpdate({ session, key, items, node }, options = {}) {
    if (!Array.isArray(items) || items.length === 0) return;

    withHistoryStore(session, options, historyStore => {
        historyStore.logDecision({
            decisionType: "session_memory_updated",
            queryText: session.objective,
            rationale: `Added ${items.length} ${key} entries.`,
            resultJson: {
                key,
                count: items.length,
                nodeId: node?.id || null,
                nodeType: node?.type || null,
                items,
            },
        });
        updateSessionStatus(historyStore, session);
    });
}

function logSessionNodeResult({ session, node, result, eventType }, options = {}) {
    withHistoryStore(session, options, historyStore => {
        historyStore.logTask({
            taskText: `${session.objective} :: ${node.id}`,
            mode: session.mode,
            selectedTier: session.selectedTier,
            suggestedSkillId: session.selectedSkill?.id || null,
            intentSummary: `Workflow node ${node.id} (${node.type}) recorded as ${node.status}.`,
            status: node.status || "recorded",
        });

        historyStore.logDecision({
            decisionType: eventType || "node_result_submitted",
            queryText: session.objective,
            rationale: `Node ${node.id} ${node.status || NODE_STATUSES.COMPLETED}.`,
            resultJson: {
                nodeId: node.id,
                nodeType: node.type,
                nodeStatus: node.status,
                sessionStatus: session.status,
                result,
            },
        });
        updateSessionStatus(historyStore, session);
    });
}

function logSessionDecision({ session, approval, decision, reason }, options = {}) {
    withHistoryStore(session, options, historyStore => {
        historyStore.logDecision({
            decisionType: "approval_resolved",
            queryText: session.objective,
            rationale: reason || `Approval ${decision}.`,
            resultJson: {
                approvalId: approval?.id || null,
                decision,
                sessionStatus: session.status,
            },
        });
        updateSessionStatus(historyStore, session);
    });
}

export {
    logHistoryContextArtifacts,
    logSessionAdvance,
    logSessionApprovalRequest,
    logSessionCreated,
    logSessionDecision,
    logSessionMemoryUpdate,
    logSessionNodeResult,
    logSessionResumed,
};