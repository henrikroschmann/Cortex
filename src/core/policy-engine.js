"use strict";

/**
 * policy-engine.js
 * Infers task risk level and builds execution policies with safety boundaries.
 * Only changes when risk classification rules or command governance rules change.
 */

import { join } from "path";

const HIGH_RISK_PATTERN = /(migration|deploy|secret|credential|infra|database|schema|refactor all|cross-cutting)/;
const LOW_RISK_PATTERN  = /(document|docs|readme|comment)/;
const MED_RISK_PATTERN  = /(fix|feature|implement|update|wire|scaffold|refactor)/;

const MUTATING_NODE_TYPES = new Set([
    "implement_change",
    "repair_failure",
    "update_docs",
]);

/**
 * Infer risk level from the objective text and execution mode.
 * @param {string} objective
 * @param {"plan"|"run"|"fix"} mode
 * @returns {"high"|"medium"|"low"}
 */
function inferRiskLevel(objective, mode = "run") {
    const text = String(objective || "").toLowerCase();

    if (HIGH_RISK_PATTERN.test(text))                        return "high";
    if (mode === "plan" || LOW_RISK_PATTERN.test(text))      return "low";
    if (MED_RISK_PATTERN.test(text))                         return "medium";

    return "low";
}

/**
 * Build a complete policy object for a session from its repo path, objective, and mode.
 * @param {{ repoPath: string, objective: string, mode: string }} params
 * @returns {object}
 */
function buildPolicy({ repoPath, objective, mode }) {
    const riskLevel = inferRiskLevel(objective, mode);

    return {
        riskLevel,
        requiresApprovalForMutations: riskLevel === "high",
        commandCategories: {
            allowed:    ["read", "build", "test", "lint", "git-status"],
            restricted: ["network", "deployment", "secret-access", "destructive-git"],
        },
        fileScopes: {
            allowedRoots:   [repoPath, join(repoPath, ".cortex")],
            deniedPatterns: [".git", "node_modules", "bin", "obj"],
        },
        network: {
            allowed: false,
            reason:  "Workflow backbone defaults to offline-safe execution planning.",
        },
        branchRequirements: {
            requiredForMutations: false,
            note: "Branch workflows can be enforced by clients or future policy layers.",
        },
    };
}

/**
 * Evaluate whether a specific task graph node requires approval given the session policy.
 * @param {object} session  Session state containing a policy field.
 * @param {object} node     Task graph node with a type field.
 * @returns {{ allowed: boolean, riskLevel: string, requiresApproval: boolean, reasons: string[] }}
 */
function evaluateNodePolicy(session, node) {
    const requiresApproval =
        node.type === "request_approval" ||
        (session.policy.requiresApprovalForMutations && MUTATING_NODE_TYPES.has(node.type));

    return {
        allowed: true,
        riskLevel: session.policy.riskLevel,
        requiresApproval,
        reasons: requiresApproval
            ? ["High-risk mutating work requires approval before execution."]
            : [],
    };
}

export {
    buildPolicy,
    evaluateNodePolicy,
    inferRiskLevel,
};
