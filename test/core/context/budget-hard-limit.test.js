import test from "node:test";
import assert from "node:assert/strict";
import { selectContextPlan } from "../../../src/core/context/context-selection.js";
test("no oversized first artifact is selected under a hard budget", () => {
  const tier = "tier-3-implement";
  const manifest = { artifacts: { manifest: {path: "manifest.json", estimatedTokens: 2000, sizeBytes: 8000} },
    contextTiers: { [tier]: {artifacts: ["manifest"], estimatedTokens: 2000, sizeBytes: 8000} } };
  const plan = selectContextPlan(manifest, {requestedTier: tier, task: "implement", modelProfile: "local-32k", budgetTokens: 100});
  assert.equal(plan.selectedArtifacts.length, 0);
  assert.equal(plan.estimatedTokens, 0);
  assert.ok(plan.estimatedTokens <= plan.budgetTokens);
  assert.ok(plan.warnings.some(warning => warning.includes("No artifact fits")));
});
