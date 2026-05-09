"use strict";

import { buildTierBudget } from "./budget-profile.js";
import { resolveBudgetWindow } from "./runtime-profiles.js";

const STRATEGY_ORDERS = {
  "tier-1-orient": [
    "manifest",
    "architecture",
    "entrypoints",
    "repoMapCompact",
    "repoMap",
  ],
  "tier-2-navigate": [
    "manifest",
    "architecture",
    "entrypoints",
    "repoMapCompact",
    "repoSymbolsRanked",
    "semanticIndex",
    "facts",
    "relations",
  ],
  "tier-3-implement": [
    "manifest",
    "architecture",
    "entrypoints",
    "repoMapCompact",
    "repoSymbolsRanked",
    "semanticIndex",
    "relations",
    "mergedAst",
    "facts",
  ],
  "tier-4-review": [
    "manifest",
    "architecture",
    "entrypoints",
    "repoMapCompact",
    "repoSymbolsRanked",
    "semanticIndex",
    "relations",
    "mergedAst",
    "facts",
    "repomixCompressed",
  ],
  "tier-5-full": [
    "manifest",
    "architecture",
    "entrypoints",
    "repoMapCompact",
    "repoSymbolsRanked",
    "semanticIndex",
    "relations",
    "mergedAst",
    "facts",
    "repomixCompressed",
    "repomixFull",
  ],
};

function normalizeArtifactKey(artifact) {
  if (typeof artifact === "string") return artifact;
  return artifact?.key || null;
}

function getArtifactTokens(manifest, key) {
  return manifest?.artifacts?.[key]?.estimatedTokens ?? 0;
}

function getArtifactMeta(manifest, key) {
  const meta = manifest?.artifacts?.[key];
  if (!meta) return null;
  return {
    key,
    path: meta.path,
    estimatedTokens: meta.estimatedTokens ?? 0,
    sizeBytes: meta.sizeBytes ?? 0,
    category: meta.category || "unknown",
    flags: Array.isArray(meta.flags) ? meta.flags : [],
  };
}

function taskKeywordScore(task, key, meta) {
  const text = String(task || "").toLowerCase();
  if (!text) return 0;

  let score = 0;
  if (key.toLowerCase().includes("repo")) score += 1;
  if (meta?.category && text.includes(meta.category.replaceAll("-", " "))) score += 2;
  if ((meta?.flags || []).some(flag => text.includes(String(flag).toLowerCase()))) score += 2;
  if (/review|audit|inspect|risk/.test(text) && key.includes("repomix")) score += 4;
  if (/implement|feature|add|fix|debug|build|wire/.test(text) && ["mergedAst", "relations", "semanticIndex"].includes(key)) score += 3;
  if (/map|where|find|relationship|trace/.test(text) && ["repoMapCompact", "repoSymbolsRanked", "relations"].includes(key)) score += 4;
  return score;
}

function sortCandidateKeys(manifest, requestedTier, task) {
  const tierArtifacts = manifest?.contextTiers?.[requestedTier]?.artifacts || [];
  const preferredOrder = STRATEGY_ORDERS[requestedTier] || tierArtifacts;
  const preferredSet = new Set(preferredOrder);
  const combined = [...new Set([...preferredOrder, ...tierArtifacts])];

  return combined
    .map(key => {
      const meta = getArtifactMeta(manifest, key);
      return {
        key,
        meta,
        baseIndex: preferredOrder.indexOf(key),
        taskScore: taskKeywordScore(task, key, meta),
        inRequestedTier: tierArtifacts.includes(key),
      };
    })
    .filter(item => item.meta)
    .sort((left, right) => {
      if (left.inRequestedTier !== right.inRequestedTier) return left.inRequestedTier ? -1 : 1;
      if (left.taskScore !== right.taskScore) return right.taskScore - left.taskScore;
      if (left.baseIndex !== right.baseIndex) return left.baseIndex - right.baseIndex;
      if (preferredSet.has(left.key) !== preferredSet.has(right.key)) return preferredSet.has(left.key) ? -1 : 1;
      return left.key.localeCompare(right.key);
    })
    .map(item => item.key);
}

function buildSelectedArtifactList(manifest, artifactKeys) {
  return artifactKeys
    .map(key => getArtifactMeta(manifest, key))
    .filter(Boolean);
}

function sumTokens(manifest, artifactKeys) {
  return artifactKeys.reduce((sum, key) => sum + getArtifactTokens(manifest, key), 0);
}

function chooseAppliedTier(requestedTier, tokenPolicy) {
  if (tokenPolicy?.allowFullTier === false && requestedTier === "tier-5-full") {
    return "tier-4-review";
  }
  return requestedTier;
}

function selectContextPlan(manifest, {
  requestedTier,
  task,
  modelProfile,
  budgetTokens,
  tokenPolicy,
  preserveStaticLoad = false,
} = {}) {
  const appliedTier = chooseAppliedTier(requestedTier, tokenPolicy);
  const budgetWindow = resolveBudgetWindow({ modelProfile, budgetTokens, tokenPolicy });
  const requestedBudget = buildTierBudget(manifest, appliedTier, {
    modelProfile: budgetWindow.modelProfile,
    budgetTokens: budgetWindow.effectiveBudgetTokens,
  });
  const requestedArtifacts = manifest?.contextTiers?.[appliedTier]?.artifacts || [];
  const requestedArtifactDetails = buildSelectedArtifactList(manifest, requestedArtifacts);
  const requestedFitsBudget = requestedBudget.fitsBudget;

  if (preserveStaticLoad) {
    return {
      requestedTier,
      appliedTier,
      strategy: "static-tier",
      modelProfile: budgetWindow.modelProfile,
      usableInputTokens: budgetWindow.usableInputTokens,
      budgetTokens: budgetWindow.effectiveBudgetTokens,
      selectedArtifacts: requestedArtifactDetails,
      excludedArtifacts: [],
      estimatedTokens: requestedBudget.estimatedTokens,
      fitsBudget: requestedFitsBudget,
      overflowTokens: requestedBudget.overflowTokens,
      requestedFitsBudget,
      warnings: [...budgetWindow.warnings, ...requestedBudget.warnings],
      rationale: requestedFitsBudget
        ? `Selected full ${appliedTier} artifact set.`
        : `Preserved full ${appliedTier} artifact set for compatibility despite budget overflow.`,
    };
  }

  if (requestedFitsBudget) {
    return {
      requestedTier,
      appliedTier,
      strategy: "static-tier",
      modelProfile: budgetWindow.modelProfile,
      usableInputTokens: budgetWindow.usableInputTokens,
      budgetTokens: budgetWindow.effectiveBudgetTokens,
      selectedArtifacts: requestedArtifactDetails,
      excludedArtifacts: [],
      estimatedTokens: requestedBudget.estimatedTokens,
      fitsBudget: true,
      overflowTokens: 0,
      requestedFitsBudget: true,
      warnings: [...budgetWindow.warnings, ...requestedBudget.warnings],
      rationale: `Requested ${appliedTier} tier fits within the active budget.`,
    };
  }

  const candidateKeys = sortCandidateKeys(manifest, appliedTier, task);
  const selectedKeys = [];
  let usedTokens = 0;

  for (const key of candidateKeys) {
    const artifactTokens = getArtifactTokens(manifest, key);
    if (selectedKeys.length > 0 && usedTokens + artifactTokens > budgetWindow.effectiveBudgetTokens) {
      continue;
    }
    selectedKeys.push(key);
    usedTokens += artifactTokens;
  }

  const excludedKeys = requestedArtifacts.filter(key => !selectedKeys.includes(key));
  return {
    requestedTier,
    appliedTier,
    strategy: "budgeted-repo-map",
    modelProfile: budgetWindow.modelProfile,
    usableInputTokens: budgetWindow.usableInputTokens,
    budgetTokens: budgetWindow.effectiveBudgetTokens,
    selectedArtifacts: buildSelectedArtifactList(manifest, selectedKeys),
    excludedArtifacts: buildSelectedArtifactList(manifest, excludedKeys).map(artifact => ({
      ...artifact,
      reason: "Excluded to stay within budget.",
    })),
    estimatedTokens: sumTokens(manifest, selectedKeys),
    fitsBudget: true,
    overflowTokens: requestedBudget.overflowTokens,
    requestedFitsBudget: false,
    warnings: [...budgetWindow.warnings, ...requestedBudget.warnings],
    rationale: `Requested ${appliedTier} tier exceeded budget; selected a repo-map-first slice instead.`,
  };
}

export {
  buildSelectedArtifactList,
  selectContextPlan,
};

export default {
  buildSelectedArtifactList,
  selectContextPlan,
};
