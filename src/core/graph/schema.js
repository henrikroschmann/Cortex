export const GRAPH_VERSION = "graph-v1";

export const NodeTypes = {
  SYMBOL: "symbol",
  FILE: "file",
  EVENT: "event",
  SERVICE: "service",
  DATA_ENTITY: "data-entity",
};

export const EdgeTypes = {
  CALLS: "calls",
  PUBLISHES: "publishes",
  SUBSCRIBES: "subscribes",
  READS: "reads",
  WRITES: "writes",
  CONTAINS: "contains",
  IMPORTS: "imports",
};

export const EvidenceWeights = {
  ast: 1,
  typed: 0.9,
  event: 0.9,
  config: 0.75,
  fact: 0.65,
  naming: 0.55,
  import: 0.35,
  text: 0.25,
  unknown: 0.5,
};

export const EdgeTypeWeights = {
  [EdgeTypes.CALLS]: 1,
  [EdgeTypes.PUBLISHES]: 0.95,
  [EdgeTypes.SUBSCRIBES]: 0.95,
  [EdgeTypes.WRITES]: 0.85,
  [EdgeTypes.READS]: 0.75,
  [EdgeTypes.IMPORTS]: 0.45,
  [EdgeTypes.CONTAINS]: 0.25,
};

export const ImpactEdgeTypes = new Set([
  EdgeTypes.CALLS,
  EdgeTypes.PUBLISHES,
  EdgeTypes.SUBSCRIBES,
  EdgeTypes.READS,
  EdgeTypes.WRITES,
  EdgeTypes.IMPORTS,
]);

export function clampConfidence(value, fallback = 0.5) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(1, Math.max(0, number));
}

export function evidenceWeight(type) {
  return EvidenceWeights[type] ?? EvidenceWeights.unknown;
}

export function confidenceFromEvidence(evidence = []) {
  if (!Array.isArray(evidence) || evidence.length === 0) {
    return EvidenceWeights.unknown;
  }

  const weights = evidence.map(item => {
    if (Number.isFinite(Number(item?.weight))) {
      return clampConfidence(item.weight);
    }
    return evidenceWeight(item?.type);
  });

  return clampConfidence(weights.reduce((sum, value) => sum + value, 0) / weights.length);
}

export function normalizeEdgeConfidence(edge) {
  if (Number.isFinite(Number(edge?.confidence))) {
    return clampConfidence(edge.confidence);
  }
  return confidenceFromEvidence(edge?.evidence);
}

