"use strict";

const TASK_MODES = ["plan", "run", "fix", "implement"];
const DEFAULT_TASK_MODE = "run";
const REVIEW_TIERS = new Set(["tier-4-review", "tier-5-full"]);

function normalizeMode(mode) {
    return TASK_MODES.includes(mode) ? mode : DEFAULT_TASK_MODE;
}

function selectTier(task) {
    const t = String(task || "").toLowerCase();
    const fullKw = ["debug", "trace", "cross-cutting", "dependency", "impact", "all files"];
    const reviewKw = ["review", "audit", "check", "validate", "inspect", "analyze", "lint"];
    const implementKw = [
        "create", "add", "scaffold", "wire", "implement", "build", "write",
        "register", "fix", "migrate", "refactor", "update", "extend",
    ];
    const orientKw = [
        "where", "what is", "explain", "describe", "overview", "understand",
        "how does", "show me",
    ];

    if (fullKw.some(keyword => t.includes(keyword))) return "tier-5-full";
    if (reviewKw.some(keyword => t.includes(keyword))) return "tier-4-review";
    if (implementKw.some(keyword => t.includes(keyword))) return "tier-3-implement";
    if (orientKw.some(keyword => t.includes(keyword))) return "tier-1-orient";
    return "tier-2-navigate";
}

function getTierArtifacts(manifest, tier) {
    const tierData = manifest.contextTiers?.[tier];
    const artifacts = (tierData?.artifacts || [])
        .map(key => ({
            key,
            path: manifest.artifacts[key]?.path,
            estimatedTokens: manifest.artifacts[key]?.estimatedTokens ?? 0,
            sizeBytes: manifest.artifacts[key]?.sizeBytes ?? 0,
        }))
        .filter(artifact => artifact.path);

    return {
        tierData,
        artifacts,
    };
}

export {
    DEFAULT_TASK_MODE,
    REVIEW_TIERS,
    TASK_MODES,
    getTierArtifacts,
    normalizeMode,
    selectTier,
};

export default {
    DEFAULT_TASK_MODE,
    REVIEW_TIERS,
    TASK_MODES,
    getTierArtifacts,
    normalizeMode,
    selectTier,
};
