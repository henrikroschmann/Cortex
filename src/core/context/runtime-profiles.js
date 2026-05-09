"use strict";

const DEFAULT_CONTEXT_WINDOW_PROFILE = "local-32k";

const CONTEXT_WINDOW_PROFILES = {
  "local-32k": {
    id: "local-32k",
    displayName: "Local 32k",
    maxContextTokens: 32_768,
    reserveOutputTokens: 2_048,
    reserveToolTokens: 4_096,
  },
  "cloud-200k": {
    id: "cloud-200k",
    displayName: "Hosted 200k",
    maxContextTokens: 200_000,
    reserveOutputTokens: 12_000,
    reserveToolTokens: 20_000,
  },
};

function normalizePositiveInteger(value) {
  if (!Number.isFinite(value)) return null;
  const normalized = Math.floor(value);
  return normalized > 0 ? normalized : null;
}

function withUsableInputTokens(profile) {
  const maxContextTokens = normalizePositiveInteger(profile?.maxContextTokens) || 0;
  const reserveOutputTokens = normalizePositiveInteger(profile?.reserveOutputTokens) || 0;
  const reserveToolTokens = normalizePositiveInteger(profile?.reserveToolTokens) || 0;
  const usableInputTokens = Math.max(0, maxContextTokens - reserveOutputTokens - reserveToolTokens);

  return {
    ...profile,
    maxContextTokens,
    reserveOutputTokens,
    reserveToolTokens,
    usableInputTokens,
  };
}

function listContextWindowProfiles() {
  return Object.values(CONTEXT_WINDOW_PROFILES).map(withUsableInputTokens);
}

function getContextWindowProfile(profileId = DEFAULT_CONTEXT_WINDOW_PROFILE) {
  const selected = CONTEXT_WINDOW_PROFILES[profileId] || CONTEXT_WINDOW_PROFILES[DEFAULT_CONTEXT_WINDOW_PROFILE];
  return withUsableInputTokens(selected);
}

function resolveBudgetWindow({
  modelProfile = DEFAULT_CONTEXT_WINDOW_PROFILE,
  budgetTokens,
  tokenPolicy,
} = {}) {
  const profile = getContextWindowProfile(modelProfile);
  const warnings = [];
  const policyDefaultBudget = normalizePositiveInteger(tokenPolicy?.defaultBudgetTokens);
  const policyMaxBudget = normalizePositiveInteger(tokenPolicy?.maxBudgetTokens);
  const requestedBudgetTokens = normalizePositiveInteger(budgetTokens);

  let effectiveBudgetTokens = requestedBudgetTokens ?? policyDefaultBudget ?? profile.usableInputTokens;

  if (policyMaxBudget && effectiveBudgetTokens > policyMaxBudget) {
    warnings.push(
      `Requested budget capped by skill tokenPolicy maxBudgetTokens (${policyMaxBudget.toLocaleString()}).`
    );
    effectiveBudgetTokens = policyMaxBudget;
  }

  if (effectiveBudgetTokens > profile.usableInputTokens) {
    warnings.push(
      `Requested budget capped by model profile usable input budget (${profile.usableInputTokens.toLocaleString()}).`
    );
    effectiveBudgetTokens = profile.usableInputTokens;
  }

  return {
    modelProfile: profile.id,
    profile,
    requestedBudgetTokens,
    effectiveBudgetTokens,
    usableInputTokens: profile.usableInputTokens,
    warnings,
  };
}

export {
  CONTEXT_WINDOW_PROFILES,
  DEFAULT_CONTEXT_WINDOW_PROFILE,
  getContextWindowProfile,
  listContextWindowProfiles,
  resolveBudgetWindow,
};

export default {
  CONTEXT_WINDOW_PROFILES,
  DEFAULT_CONTEXT_WINDOW_PROFILE,
  getContextWindowProfile,
  listContextWindowProfiles,
  resolveBudgetWindow,
};
