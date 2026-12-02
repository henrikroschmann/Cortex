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
  "local-96k": {
    id: "local-96k", displayName: "Local 96k", maxContextTokens: 98_304,
    reserveOutputTokens: 8_192, reserveToolTokens: 8_192,
  },
  "local-175k": {
    id: "local-175k", displayName: "Local 175k", maxContextTokens: 175_000,
    reserveOutputTokens: 12_000, reserveToolTokens: 16_000,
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
  const selected = Object.hasOwn(CONTEXT_WINDOW_PROFILES, profileId) ? CONTEXT_WINDOW_PROFILES[profileId] : CONTEXT_WINDOW_PROFILES[DEFAULT_CONTEXT_WINDOW_PROFILE];
  return withUsableInputTokens(selected);
}

function resolveBudgetWindow({
  modelProfile = DEFAULT_CONTEXT_WINDOW_PROFILE,
  budgetTokens,
  tokenPolicy,
} = {}) {
  const profile = getContextWindowProfile(modelProfile);
  const warnings = [];
  if (!Object.hasOwn(CONTEXT_WINDOW_PROFILES, modelProfile)) warnings.push(`Unknown context profile "${modelProfile}"; using ${DEFAULT_CONTEXT_WINDOW_PROFILE}.`);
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
