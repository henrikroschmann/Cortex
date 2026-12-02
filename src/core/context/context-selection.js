"use strict";

import { buildTierBudget } from "./budget-profile.js";
import { buildRepomixDecision, isRepomixArtifact } from "./repomix-decision.js";
import { resolveBudgetWindow } from "./runtime-profiles.js";

const ACTIVE_FLOW_REPO_MAP_TIERS = new Set([
  "tier-3-implement",
  "tier-4-review",
  "tier-5-full",
]);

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
    "repoMap",
    "repoSymbolsRanked",
    "repoSymbolEdges",
    "graphFacts",
    "facts",
    "relations",
    "semanticIndex",
  ],
  "tier-3-implement": [
    "manifest",
    "architecture",
    "entrypoints",
    "repoMapCompact",
    "repoSymbolsRanked",
    "repoSymbolEdges",
    "graphFacts",
    "relations",
    "mergedAst",
    "semanticIndex",
    "facts",
  ],
  "tier-4-review": [
    "manifest",
    "architecture",
    "entrypoints",
    "repoMapCompact",
    "repoSymbolsRanked",
    "repoSymbolEdges",
    "graphFacts",
    "relations",
    "mergedAst",
    "semanticIndex",
    "facts",
    "repomixCompressed",
  ],
  "tier-5-full": [
    "manifest",
    "architecture",
    "entrypoints",
    "repoMapCompact",
    "repoSymbolsRanked",
    "repoSymbolEdges",
    "graphFacts",
    "relations",
    "mergedAst",
    "semanticIndex",
    "facts",
    "repomixCompressed",
    "repomixFull",
  ],
};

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

function buildSelectedArtifactList(manifest, artifactKeys) {
  return artifactKeys
    .map(key => getArtifactMeta(manifest, key))
    .filter(Boolean);
}

function sumTokens(manifest, artifactKeys) {
  return artifactKeys.reduce((sum, key) => sum + getArtifactTokens(manifest, key), 0);
}

function taskKeywordScore(task, key, meta) {
  const text = String(task || "").toLowerCase();
  if (!text) return 0;

  let score = 0;
  if (key.toLowerCase().includes("repo")) score += 1;
  if (meta?.category && text.includes(meta.category.replaceAll("-", " "))) score += 2;
  if ((meta?.flags || []).some(flag => text.includes(String(flag).toLowerCase()))) score += 2;
  if (/review|audit|inspect|risk/.test(text) && ["repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst"].includes(key)) score += 4;
  if (/implement|feature|add|fix|debug|build|wire/.test(text) && ["repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst", "semanticIndex"].includes(key)) score += 3;
  if (/map|where|find|relationship|trace/.test(text) && ["repoMapCompact", "repoMap", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations"].includes(key)) score += 4;
  return score;
}

function shouldUseActiveFlowRepoMapDefault({ appliedTier }) {
  return ACTIVE_FLOW_REPO_MAP_TIERS.has(appliedTier);
}

function chooseAppliedTier(requestedTier, tokenPolicy) {
  if (tokenPolicy?.allowFullTier === false && requestedTier === "tier-5-full") {
    return "tier-4-review";
  }
  return requestedTier;
}

function buildDowngrade(requestedTier, appliedTier, requestedBudget, tokenPolicy) {
  if (requestedTier !== appliedTier) {
    return {
      recommendedTier: requestedBudget?.recommendedDowngradeTier || null,
      applied: true,
      fromTier: requestedTier,
      toTier: appliedTier,
      reason: tokenPolicy?.allowFullTier === false
        ? "Full tier disabled by tokenPolicy allowFullTier=false."
        : "Requested tier was downgraded before context selection.",
    };
  }

  return {
    recommendedTier: requestedBudget?.recommendedDowngradeTier || null,
    applied: false,
    fromTier: requestedTier,
    toTier: null,
    reason: null,
  };
}

function buildEscalation({
  manifest,
  requestedTier,
  appliedTier,
  requestedBudget,
  requestedArtifacts,
  strategy,
  strategyReason,
}) {
  const tierRequiresRepomix = requestedArtifacts.some(key => isRepomixArtifact(key, manifest));
  const targetTier = requestedTier || appliedTier || null;

  if (strategy === "budgeted-repo-map") {
    return {
      available: true,
      targetTier,
      requiresRepomix: tierRequiresRepomix,
      reason: strategyReason === "active-flow-default"
        ? "Static tier bundle is treated as an explicit escalation path for active planning and review flows."
        : "Requested tier exceeded the active budget and should only be escalated deliberately.",
      guidance: requestedBudget?.escalationGuidance || null,
    };
  }

  return {
    available: false,
    targetTier: null,
    requiresRepomix: false,
    reason: null,
    guidance: requestedBudget?.escalationGuidance || null,
  };
}

function buildExcludedArtifacts(manifest, requestedArtifacts, selectedKeys, { strategyReason }) {
  const selectedSet = new Set(selectedKeys);
  return buildSelectedArtifactList(
    manifest,
    requestedArtifacts.filter(key => !selectedSet.has(key)),
  ).map(artifact => {
    let reason = "Excluded to stay within budget.";
    if (strategyReason === "active-flow-default" && isRepomixArtifact(artifact.key, manifest)) {
      reason = "Excluded from the default graph-first active-flow baseline; available through explicit escalation.";
    } else if (strategyReason === "active-flow-default") {
      reason = "Excluded from the default graph-first active-flow baseline.";
    }
    return {
      ...artifact,
      reason,
    };
  });
}

function sortCandidateKeys(manifest, requestedTier, task, options = {}) {
  const tierArtifacts = manifest?.contextTiers?.[requestedTier]?.artifacts || [];
  const preferredOrder = STRATEGY_ORDERS[requestedTier] || tierArtifacts;
  const preferredSet = new Set(preferredOrder);
  const combined = [...new Set([...preferredOrder, ...tierArtifacts])];
  const excludeRepomix = options.excludeRepomix === true;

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
    .filter(item => !(excludeRepomix && isRepomixArtifact(item.key, manifest)))
    .sort((left, right) => {
      if (left.inRequestedTier !== right.inRequestedTier) return left.inRequestedTier ? -1 : 1;
      if (left.taskScore !== right.taskScore) return right.taskScore - left.taskScore;
      if (left.baseIndex !== right.baseIndex) return left.baseIndex - right.baseIndex;
      if (preferredSet.has(left.key) !== preferredSet.has(right.key)) return preferredSet.has(left.key) ? -1 : 1;
      return left.key.localeCompare(right.key);
    })
    .map(item => item.key);
}

function buildBudgetedRepoMapPlan({
  manifest,
  requestedTier,
  appliedTier,
  task,
  budgetWindow,
  requestedBudget,
  requestedArtifacts,
  strategyReason,
  warnings,
}) {
  const excludeRepomix = strategyReason === "active-flow-default";
  const candidateKeys = sortCandidateKeys(manifest, appliedTier, task, { excludeRepomix });
  const selectedKeys = [];
  let usedTokens = 0;

  for (const key of candidateKeys) {
    const artifactTokens = getArtifactTokens(manifest, key);
    if (usedTokens + artifactTokens > budgetWindow.effectiveBudgetTokens) {
      continue;
    }
    selectedKeys.push(key);
    usedTokens += artifactTokens;
  }

  if (selectedKeys.length === 0) warnings.push("No artifact fits the active token budget; request a smaller slice or increase the budget.");
  const excludedArtifacts = buildExcludedArtifacts(manifest, requestedArtifacts, selectedKeys, {
    strategyReason,
  });
  const escalation = buildEscalation({
    manifest,
    requestedTier,
    appliedTier,
    requestedBudget,
    requestedArtifacts,
    strategy: "budgeted-repo-map",
    strategyReason,
  });
  const selectedArtifacts = buildSelectedArtifactList(manifest, selectedKeys);
  const repomixDecision = buildRepomixDecision({
    manifest,
    selectedArtifacts,
    escalation,
    requestedTier,
    appliedTier,
  });

  return {
    requestedTier,
    appliedTier,
    strategy: "budgeted-repo-map",
    strategyReason,
    modelProfile: budgetWindow.modelProfile,
    usableInputTokens: budgetWindow.usableInputTokens,
    budgetTokens: budgetWindow.effectiveBudgetTokens,
    selectedArtifacts,
    excludedArtifacts,
    estimatedTokens: sumTokens(manifest, selectedKeys),
    fitsBudget: usedTokens <= budgetWindow.effectiveBudgetTokens,
    overflowTokens: Math.max(0,usedTokens-budgetWindow.effectiveBudgetTokens),
    requestedOverflowTokens: requestedBudget.overflowTokens,
    requestedFitsBudget: requestedBudget.fitsBudget,
    requestedTierWarnings: requestedBudget.warnings,
    warnings: [...budgetWindow.warnings,...(selectedKeys.length===0?["No artifact fits the active token budget; request a smaller slice or increase the budget."]:[])],
    rationale: strategyReason === "active-flow-default"
      ? `Using graph-first repo-map loading as the default active-flow path on ${appliedTier}.`
      : `Requested ${appliedTier} tier exceeded budget; selected a repo-map-first slice instead.`,
    downgrade: buildDowngrade(requestedTier, appliedTier, requestedBudget),
    escalation,
    repomixDecision,
  };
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
    tokenPolicy,
  });
  const requestedArtifacts = manifest?.contextTiers?.[appliedTier]?.artifacts || [];
  const requestedArtifactDetails = buildSelectedArtifactList(manifest, requestedArtifacts);
  const requestedFitsBudget = requestedBudget.fitsBudget;
  const warnings = [...budgetWindow.warnings, ...requestedBudget.warnings];

  if (preserveStaticLoad) {
    const repomixDecision = buildRepomixDecision({
      manifest,
      selectedArtifacts: requestedArtifactDetails,
      escalation: {
        available: false,
        targetTier: null,
        requiresRepomix: false,
      },
      requestedTier,
      appliedTier,
    });
    return {
      requestedTier,
      appliedTier,
      strategy: "static-tier",
      strategyReason: "compatibility-static",
      modelProfile: budgetWindow.modelProfile,
      usableInputTokens: budgetWindow.usableInputTokens,
      budgetTokens: budgetWindow.effectiveBudgetTokens,
      selectedArtifacts: requestedArtifactDetails,
      excludedArtifacts: [],
      estimatedTokens: requestedBudget.estimatedTokens,
      fitsBudget: requestedFitsBudget,
      overflowTokens: requestedBudget.overflowTokens,
      requestedFitsBudget,
      warnings,
      rationale: requestedFitsBudget
        ? `Selected full ${appliedTier} artifact set.`
        : `Preserved full ${appliedTier} artifact set for compatibility despite budget overflow.`,
      downgrade: buildDowngrade(requestedTier, appliedTier, requestedBudget, tokenPolicy),
      escalation: buildEscalation({
        manifest,
        requestedTier,
        appliedTier,
        requestedBudget,
        requestedArtifacts,
        strategy: "static-tier",
        strategyReason: "compatibility-static",
      }),
      repomixDecision,
    };
  }

  if (shouldUseActiveFlowRepoMapDefault({ appliedTier })) {
    return buildBudgetedRepoMapPlan({
      manifest,
      requestedTier,
      appliedTier,
      task,
      budgetWindow,
      requestedBudget,
      requestedArtifacts,
      strategyReason: "active-flow-default",
      warnings,
    });
  }

  if (requestedFitsBudget) {
    const escalation = buildEscalation({
      manifest,
      requestedTier,
      appliedTier,
      requestedBudget,
      requestedArtifacts,
      strategy: "static-tier",
      strategyReason: "fits-budget-static",
    });
    const repomixDecision = buildRepomixDecision({
      manifest,
      selectedArtifacts: requestedArtifactDetails,
      escalation,
      requestedTier,
      appliedTier,
    });
    return {
      requestedTier,
      appliedTier,
      strategy: "static-tier",
      strategyReason: "fits-budget-static",
      modelProfile: budgetWindow.modelProfile,
      usableInputTokens: budgetWindow.usableInputTokens,
      budgetTokens: budgetWindow.effectiveBudgetTokens,
      selectedArtifacts: requestedArtifactDetails,
      excludedArtifacts: [],
      estimatedTokens: requestedBudget.estimatedTokens,
      fitsBudget: true,
      overflowTokens: 0,
      requestedFitsBudget: true,
      warnings,
      rationale: `Requested ${appliedTier} tier fits within the active budget.`,
      downgrade: buildDowngrade(requestedTier, appliedTier, requestedBudget, tokenPolicy),
      escalation,
      repomixDecision,
    };
  }

  return buildBudgetedRepoMapPlan({
    manifest,
    requestedTier,
    appliedTier,
    task,
    budgetWindow,
    requestedBudget,
    requestedArtifacts,
    strategyReason: "overflow-fallback",
    warnings,
  });
}

export {
  buildSelectedArtifactList,
  selectContextPlan,
  shouldUseActiveFlowRepoMapDefault,
};

export default {
  buildSelectedArtifactList,
  selectContextPlan,
  shouldUseActiveFlowRepoMapDefault,
};
