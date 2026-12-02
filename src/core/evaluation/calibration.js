// Score explicit, settled binary predictions. This is descriptive evaluation,
// not a source of policy or permission to promote memories.
export function scorePredictions(records) {
  if (!Array.isArray(records) || records.length > 10000) throw new Error("Expected at most 10000 prediction records");
  const ids = new Set();
  const buckets = Array.from({length: 5}, (_, i) => ({lower: i / 5, upper: (i + 1) / 5, count: 0, predicted: 0, observed: 0}));
  let loss = 0, settled = 0;
  for (const record of records) {
    if (!record || typeof record.id !== "string" || !record.id.trim() || ids.has(record.id) ||
        typeof record.subject !== "string" || !record.subject.trim() ||
        !Number.isFinite(record.probability) || record.probability < 0 || record.probability > 1 ||
        typeof record.predictedAt !== "string" || !Number.isFinite(Date.parse(record.predictedAt)) ||
        ![null, true, false].includes(record.outcome)) throw new Error("Invalid or duplicate prediction");
    ids.add(record.id);
    if (record.outcome === null) continue;
    if (typeof record.evidenceRef !== "string" || !record.evidenceRef.trim() ||
        typeof record.observedAt !== "string" || !Number.isFinite(Date.parse(record.observedAt)) ||
        Date.parse(record.observedAt) <= Date.parse(record.predictedAt)) throw new Error("Settled prediction requires later observation and evidence reference");
    const observed = Number(record.outcome);
    const bucket = buckets[Math.min(4, Math.floor(record.probability * 5))];
    bucket.count++; bucket.predicted += record.probability; bucket.observed += observed;
    settled++; loss += (record.probability - observed) ** 2;
  }
  return {total: records.length, settled, unresolved: records.length - settled,
    brierScore: settled ? loss / settled : null,
    buckets: buckets.map(({lower, upper, count, predicted, observed}) => ({
      lower, upper, count, meanProbability: count ? predicted / count : null,
      observedFrequency: count ? observed / count : null
    })),
    limitation: "Self-reported outcomes; evidence references are not independently validated. Small samples do not establish calibration."};
}
