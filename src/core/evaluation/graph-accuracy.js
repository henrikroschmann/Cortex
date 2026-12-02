// Evaluate an explicitly supplied edge oracle; do not infer ground truth
// from the graph under test. Call-site multiplicity is not evaluated here.
export function scoreGraphEdges(expected, actual) {
  const keys = edges => {
    if (!Array.isArray(edges)) throw new Error("Expected an edge array");
    return new Set(edges.map(edge => {
      if (!edge || ![edge.type, edge.from, edge.to].every(v => typeof v === "string" && v.length)) throw new Error("Invalid edge");
      return JSON.stringify([edge.type, edge.from, edge.to]);
    }));
  };
  const truth = keys(expected), predicted = keys(actual);
  const missing = [...truth].filter(key => !predicted.has(key));
  const unexpected = [...predicted].filter(key => !truth.has(key));
  const truePositive = truth.size - missing.length;
  return {truePositive, falsePositive: unexpected.length, falseNegative: missing.length,
    precision: predicted.size ? truePositive / predicted.size : null,
    recall: truth.size ? truePositive / truth.size : null,
    missing: missing.map(JSON.parse), unexpected: unexpected.map(JSON.parse)};
}
