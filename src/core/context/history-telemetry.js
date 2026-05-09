"use strict";

import { createHistoryStore } from "../history-store.js";

const STORE_CACHE = new Map();

function getStore(repoPath) {
  if (STORE_CACHE.has(repoPath)) return STORE_CACHE.get(repoPath);

  const store = createHistoryStore({ repoPath });
  const status = store.init();
  if (status.enabled) {
    store.startSession({});
  }
  STORE_CACHE.set(repoPath, { store, status });
  return STORE_CACHE.get(repoPath);
}

function logRouteDecision(repoPath, payload) {
  const { store, status } = getStore(repoPath);
  if (!status.enabled) return;

  store.logDecision({
    decisionType: "route_task",
    queryText: payload.task || null,
    rationale: payload.reason || null,
    resultJson: payload,
  });
}

function logContextLoad(repoPath, payload) {
  const { store, status } = getStore(repoPath);
  if (!status.enabled) return;

  for (const artifact of payload.artifacts || []) {
    store.logContextAccess({
      artifactKey: artifact.key,
      artifactPath: artifact.path,
      bytesAccessed: artifact.sizeBytes ?? null,
      estimatedTokens: artifact.estimatedTokens ?? null,
      truncated: artifact.truncated === true,
      requestedTier: payload.requestedTier || payload.tier || null,
      modelProfile: payload.modelProfile || null,
      budgetTokens: payload.budgetTokens ?? null,
      usableInputTokens: payload.usableInputTokens ?? null,
      selectedContextPlan: payload.selectedContextPlan?.strategy || null,
      excludedArtifactsJson: JSON.stringify(payload.excludedArtifacts || []),
    });
  }

  store.logDecision({
    decisionType: "load_context",
    queryText: payload.task || null,
    rationale: payload.selectedContextPlan?.rationale || null,
    resultJson: {
      requestedTier: payload.requestedTier || payload.tier || null,
      modelProfile: payload.modelProfile || null,
      budgetTokens: payload.budgetTokens ?? null,
      usableInputTokens: payload.usableInputTokens ?? null,
      selectedContextPlan: payload.selectedContextPlan || null,
      excludedArtifacts: payload.excludedArtifacts || [],
    },
  });
}

export {
  logContextLoad,
  logRouteDecision,
};

export default {
  logContextLoad,
  logRouteDecision,
};
