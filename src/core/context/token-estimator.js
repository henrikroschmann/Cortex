"use strict";

const TOKEN_ESTIMATOR = {
  id: "heuristic-byte-ratio",
  version: "v1",
  description: "Approximate tokens using a fixed ratio of 1 token per 4 bytes.",
  bytesPerToken: 4,
};

function estimateTokensFromBytes(sizeBytes) {
  const bytes = Number.isFinite(sizeBytes) ? Math.max(0, Math.floor(sizeBytes)) : 0;
  return Math.ceil(bytes / TOKEN_ESTIMATOR.bytesPerToken);
}

function getTokenEstimatorMetadata() {
  return { ...TOKEN_ESTIMATOR };
}

export {
  TOKEN_ESTIMATOR,
  estimateTokensFromBytes,
  getTokenEstimatorMetadata,
};

export default {
  TOKEN_ESTIMATOR,
  estimateTokensFromBytes,
  getTokenEstimatorMetadata,
};
