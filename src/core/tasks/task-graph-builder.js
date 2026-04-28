"use strict";

/**
 * task-graph-builder.js
 * Builds a task graph (DAG of nodes) from an engineering objective.
 * Only changes when the canonical workflow shape or node sequencing rules change.
 */

import { NODE_STATUSES, NODE_TYPES } from "../workflow-constants.js";
import { createNode } from "./task-node.js";
import { initializeNodeStates } from "./task-state.js";

const PRE_COMPLETED = {
    status: NODE_STATUSES.COMPLETED,
    result: { success: true },
};

/**
 * Build the ordered list of task graph nodes for a session.
 * Nodes are returned in execution order; skipped nodes are included
 * so sequencers can track full context.
 *
 * @param {{ objective, mode, tier, suggestedSkill, requiresApproval }} params
 * @returns {object[]}
 */
function buildTaskGraph({ objective, mode, tier, suggestedSkill, requiresApproval }) {
    const nodes = [
        createNode("analyze",        NODE_TYPES.ANALYZE_REPO,   "Analyze Repo",    "Ensure repository analysis artifacts are fresh.", { ...PRE_COMPLETED, allowedActions: ["analyze_repo"], expectedOutput: { manifest: "Fresh .cortex manifest" } }),
        createNode("select_context", NODE_TYPES.SELECT_CONTEXT, "Select Context",  "Choose the minimum viable context tier.", { ...PRE_COMPLETED, allowedActions: ["load_context"], expectedOutput: { selectedTier: tier }, result: { success: true, selectedTier: tier } }),
        createNode("select_skill",   NODE_TYPES.SELECT_SKILL,   "Select Skill",    "Route the task to the best matching repository skill.", { ...PRE_COMPLETED, allowedActions: ["list_skills", "get_skill_with_context"], expectedOutput: { skill: suggestedSkill?.id ?? null }, result: { success: true, skill: suggestedSkill ?? null } }),
        createNode("plan",           NODE_TYPES.PLAN_CHANGE,    "Plan Change",     `Produce a decision-ready plan for "${objective}".`, {
            allowedActions: ["get_skill_with_context", "load_context"],
            expectedOutput: { summary: "Structured plan", touchedAreas: [], risks: [] },
        }),
    ];

    if (requiresApproval) {
        nodes.push(createNode("approval", NODE_TYPES.REQUEST_APPROVAL, "Request Approval", "Request approval before mutating high-risk code paths.", {
            allowedActions:  ["request_approval", "record_user_decision"],
            expectedOutput:  { approvalId: "Approval id", decision: "approved or rejected" },
            requiresApproval: true,
        }));
    }

    nodes.push(
        createNode("implement", NODE_TYPES.IMPLEMENT_CHANGE, "Implement Change", `Implement "${objective}" following repo conventions.`, {
            allowedActions: ["edit", "run_commands", "get_skill_with_context"],
            expectedOutput: { reasoningSummary: "", filesTouched: [], commandsExecuted: [], unresolvedBlockers: [] },
            retryPolicy:    { maxAttempts: 2 },
        }),
        createNode("verify", NODE_TYPES.RUN_VERIFICATION, "Run Verification", "Validate the change and classify any failures.", {
            allowedActions: ["run_verification"],
            expectedOutput: { success: true, classification: "passed", evidence: [] },
            retryPolicy:    { maxAttempts: 3 },
        }),
        createNode("repair", NODE_TYPES.REPAIR_FAILURE, "Repair Failure", "Repair verification failures or unblock execution.", {
            allowedActions: ["edit", "run_commands", "load_context"],
            expectedOutput: { reasoningSummary: "", filesTouched: [], unresolvedBlockers: [] },
            retryPolicy:    { maxAttempts: 2 },
            status:         NODE_STATUSES.SKIPPED,
        }),
        createNode("docs",   NODE_TYPES.UPDATE_DOCS,     "Update Docs",     "Update target-repository documentation for delivered behavior and flow changes.", {
            allowedActions: ["edit_docs"],
            expectedOutput: { docsTouched: [], mermaidUpdated: false },
        }),
        createNode("review", NODE_TYPES.PREPARE_REVIEW,  "Prepare Review",  "Prepare the final review summary with validation evidence and residual risks.", {
            allowedActions: ["summarize", "list_session_events"],
            expectedOutput: { summary: "Review-ready summary", residualRisks: [] },
        }),
    );

    if (mode === "plan") {
        const planVisible = new Set(["analyze", "select_context", "select_skill", "plan"]);
        return { nodes: initializeNodeStates(nodes.map(node =>
            planVisible.has(node.id) ? node : { ...node, status: NODE_STATUSES.SKIPPED },
        )) };
    }

    return { nodes: initializeNodeStates(nodes) };
}

export { buildTaskGraph };
