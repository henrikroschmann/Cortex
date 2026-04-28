"use strict";

/**
 * workflow-constants.js
 * Single source of truth for all workflow domain enums and static profiles.
 * Only changes when domain requirements change (new statuses, profiles, adapters).
 */

const SESSION_STATUSES = {
    RUNNING: "running",
    BLOCKED: "blocked",
    COMPLETED: "completed",
    FAILED: "failed",
};

const NODE_STATUSES = {
    PENDING: "pending",
    IN_PROGRESS: "in_progress",
    COMPLETED: "completed",
    FAILED: "failed",
    BLOCKED: "blocked",
    SKIPPED: "skipped",
};

const NODE_TYPES = {
    ANALYZE_REPO: "analyze_repo",
    SELECT_CONTEXT: "select_context",
    SELECT_SKILL: "select_skill",
    PLAN_CHANGE: "plan_change",
    REQUEST_APPROVAL: "request_approval",
    IMPLEMENT_CHANGE: "implement_change",
    RUN_VERIFICATION: "run_verification",
    REPAIR_FAILURE: "repair_failure",
    UPDATE_DOCS: "update_docs",
    PREPARE_REVIEW: "prepare_review",
    REQUEST_USER_INPUT: "request_user_input",
};

const VALIDATION_PROFILES = {
    fast: {
        id: "fast",
        description: "Quick validation for compile, smoke, or focused checks.",
        commandHints: ["npm test", "dotnet test", "npm run lint", "dotnet build"],
    },
    repo_default: {
        id: "repo_default",
        description: "Repository-default validation path with the most common checks.",
        commandHints: ["npm test", "dotnet test", "npm run ci", "dotnet build"],
    },
    review: {
        id: "review",
        description: "Review-oriented validation focused on diff quality and static checks.",
        commandHints: ["npm test", "npm run lint", "dotnet test", "git diff --stat"],
    },
    full: {
        id: "full",
        description: "Exhaustive validation when confidence or risk requires it.",
        commandHints: ["npm test", "npm run ci", "dotnet test", "dotnet build"],
    },
};

const EXECUTION_ADAPTERS = {
    brief_only: {
        id: "brief_only",
        displayName: "Brief Only",
        description: "Returns structured work packets for a client to execute.",
    },
    generic_mcp_agent: {
        id: "generic_mcp_agent",
        displayName: "Generic MCP Agent",
        description: "Protocol-neutral adapter for MCP-capable coding agents.",
    },
    copilot_vscode: {
        id: "copilot_vscode",
        displayName: "Copilot VS Code",
        description: "Compatibility profile for Copilot-like VS Code agent clients.",
    },
};

export {
    EXECUTION_ADAPTERS,
    NODE_STATUSES,
    NODE_TYPES,
    SESSION_STATUSES,
    VALIDATION_PROFILES,
};
