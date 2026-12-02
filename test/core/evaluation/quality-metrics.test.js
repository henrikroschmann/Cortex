import test from "node:test";
import assert from "node:assert/strict";
import { scorePredictions } from "../../../src/core/evaluation/calibration.js";
import { scoreGraphEdges } from "../../../src/core/evaluation/graph-accuracy.js";

const prediction = {id: "a", subject: "commit:abc", probability: 0.8, predictedAt: "2026-01-01T10:00:00Z", outcome: true, observedAt: "2026-01-01T11:00:00Z", evidenceRef: "test-result.json"};
test("calibration scores settled outcomes and retains unresolved count", () => {
  const result = scorePredictions([prediction, {...prediction, id: "b", probability: 0.2, outcome: false}, {...prediction, id: "c", outcome: null}]);
  assert.equal(result.settled, 2);
  assert.equal(result.unresolved, 1);
  assert.ok(Math.abs(result.brierScore - 0.04) < 1e-10);
  assert.equal(result.buckets[4].observedFrequency, 1);
  assert.equal(scorePredictions([]).brierScore, null);
});
test("calibration rejects duplicate ids, invalid probability and retrospective predictions", () => {
  assert.throws(() => scorePredictions([prediction, prediction]));
  assert.throws(() => scorePredictions([{...prediction, probability: 2}]));
  assert.throws(() => scorePredictions([{...prediction, observedAt: prediction.predictedAt}]));
  assert.throws(() => scorePredictions([{...prediction, evidenceRef: ""}]));
});
test("graph accuracy exposes missing and unexpected edges", () => {
  const edge = (from, to) => ({type: "calls", from, to});
  const result = scoreGraphEdges([edge("a","b"), edge("b","c")], [edge("a","b"), edge("a","b"), edge("b","d")]);
  assert.equal(result.truePositive, 1);
  assert.equal(result.falsePositive, 1);
  assert.equal(result.falseNegative, 1);
  assert.equal(result.precision, 0.5);
  assert.equal(result.recall, 0.5);
  assert.equal(scoreGraphEdges([], []).precision, null);
});
