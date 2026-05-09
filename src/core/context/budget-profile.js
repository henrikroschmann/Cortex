import { DEFAULT_CONTEXT_WINDOW_PROFILE, resolveBudgetWindow } from "./runtime-profiles.js";

const TIER_BUDGET_PROFILES = {
  "tier-1-orient": {
    localInferenceProfile: "safe",
    safeOnLocalLlm: true,
    recommendedDowngradeTier: null,
    escalationGuidance: "Use for architecture overviews and orientation. No downgrade needed.",
    defaultWarnings: [],
  },
  "tier-2-navigate": {
    localInferenceProfile: "safe",
    safeOnLocalLlm: true,
    recommendedDowngradeTier: "tier-1-orient",
    escalationGuidance: "Prefer this tier for symbol lookup and relationship tracing before escalating to implementation or review bundles.",
    defaultWarnings: [],
  },
  "tier-3-implement": {
    localInferenceProfile: "safe",
    safeOnLocalLlm: true,
    recommendedDowngradeTier: "tier-2-navigate",
    escalationGuidance: "This is the default implementation tier for local-LLM workflows. Escalate only when review evidence requires RepoMix artifacts.",
    defaultWarnings: [],
  },
  "tier-4-review": {
    localInferenceProfile: "caution",
    safeOnLocalLlm: true,
    recommendedDowngradeTier: "tier-3-implement",
    escalationGuidance: "Review tier includes compressed RepoMix. Prefer plan/review tasks and sequential tool loops on constrained local inference.",
    defaultWarnings: [
      "Review tier includes compressed RepoMix and may be expensive on constrained local inference.",
    ],
  },
  "tier-5-full": {
    localInferenceProfile: "expensive",
    safeOnLocalLlm: false,
    recommendedDowngradeTier: "tier-4-review",
    escalationGuidance: "Full tier should be used only for explicit cross-cutting or full-source investigations. Try tier-4-review first on a local LLM workflow.",
    defaultWarnings: [
      "Full tier exposes the full RepoMix pack and is not recommended as the default path for a local-LLM workflow.",
    ],
  },
};

const HIGH_TOKEN_WARNING = 50000;
const HIGH_SIZE_WARNING_BYTES = 200000;
const ACTIVE_FLOW_REPO_MAP_TIERS = new Set(["tier-3-implement", "tier-4-review", "tier-5-full"]);

function resolveDefaultLoadDecision(tier, budgetWindow, fitsBudget) {
  if (ACTIVE_FLOW_REPO_MAP_TIERS.has(tier)) {
    return {
      defaultLoadStrategy: "budgeted-repo-map",
      defaultLoadReason: "active-flow-default",
    };
  }

  if (fitsBudget) {
    return {
      defaultLoadStrategy: "static-tier",
      defaultLoadReason: "fits-budget-static",
    };
  }

  return {
    defaultLoadStrategy: "budgeted-repo-map",
    defaultLoadReason: "overflow-fallback",
  };
}

export function buildTierBudget(manifest, tier, options = {}) {
  const tierData = manifest?.contextTiers?.[tier];
  if (!tierData) {
    throw new Error(`Unknown tier "${tier}".`);
  }

  const artifactKeys = Array.isArray(tierData.artifacts) ? tierData.artifacts : [];
  const profile = TIER_BUDGET_PROFILES[tier] || {
    localInferenceProfile: "unknown",
    safeOnLocalLlm: false,
    recommendedDowngradeTier: null,
    escalationGuidance: "No budget guidance available for this tier.",
    defaultWarnings: [],
  };

  const sizeBytes = artifactKeys.reduce(
    (sum, key) => sum + (manifest?.artifacts?.[key]?.sizeBytes ?? 0),
    0
  );
  const estimatedTokens = tierData.estimatedTokens ?? artifactKeys.reduce(
    (sum, key) => sum + (manifest?.artifacts?.[key]?.estimatedTokens ?? 0),
    0
  );
  const budgetWindow = resolveBudgetWindow({
    modelProfile: options.modelProfile || DEFAULT_CONTEXT_WINDOW_PROFILE,
    budgetTokens: options.budgetTokens,
    tokenPolicy: options.tokenPolicy,
  });
  const fitsBudget = estimatedTokens <= budgetWindow.effectiveBudgetTokens;
  const overflowTokens = Math.max(0, estimatedTokens - budgetWindow.effectiveBudgetTokens);
  const defaultLoadDecision = resolveDefaultLoadDecision(tier, budgetWindow, fitsBudget);

  const warnings = [...profile.defaultWarnings, ...budgetWindow.warnings];
  if (!fitsBudget && tier !== "tier-5-full") {
    warnings.push(
      `Estimated tier load exceeds the active ${budgetWindow.modelProfile} usable budget of ${budgetWindow.effectiveBudgetTokens.toLocaleString()} tokens.`
    );
  }
  if (estimatedTokens > HIGH_TOKEN_WARNING) {
    warnings.push("Estimated token load is high and likely to increase latency or context pressure on local inference.");
  }
  if (sizeBytes > HIGH_SIZE_WARNING_BYTES) {
    warnings.push("Tier artifact size is large enough to justify sequential tool use and explicit escalation review.");
  }

  return {
    tier,
    artifactCount: artifactKeys.length,
    estimatedTokens,
    sizeBytes,
    localInferenceProfile: profile.localInferenceProfile,
    safeOnLocalLlm: profile.safeOnLocalLlm,
    modelProfile: budgetWindow.modelProfile,
    maxContextTokens: budgetWindow.profile.maxContextTokens,
    reserveOutputTokens: budgetWindow.profile.reserveOutputTokens,
    reserveToolTokens: budgetWindow.profile.reserveToolTokens,
    usableInputTokens: budgetWindow.usableInputTokens,
    budgetTokens: budgetWindow.effectiveBudgetTokens,
    fitsBudget,
    overflowTokens,
    recommendedDowngradeTier: profile.recommendedDowngradeTier,
    escalationGuidance: profile.escalationGuidance,
    recommendedContextStrategy: defaultLoadDecision.defaultLoadStrategy,
    defaultLoadStrategy: defaultLoadDecision.defaultLoadStrategy,
    defaultLoadReason: defaultLoadDecision.defaultLoadReason,
    warnings,
  };
}

export function getTierBudgetProfile(tier) {
  return TIER_BUDGET_PROFILES[tier] || null;
}
