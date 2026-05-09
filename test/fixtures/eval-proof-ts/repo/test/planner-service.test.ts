import test from "node:test";
import assert from "node:assert/strict";
import { handlePlanArchitectureChange } from "../src/api/plan-route.ts";

test("high-risk changes require architecture review evidence", () => {
  const plan = handlePlanArchitectureChange("feature-flag-policy", "high");

  assert.equal(plan.reviewRequired, true);
  assert.ok(plan.checklist.includes("architecture-signoff"));
  assert.ok(plan.checklist.includes("review-evidence"));
});
