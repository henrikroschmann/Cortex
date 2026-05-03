import test from "node:test";
import assert from "node:assert/strict";
import { classifyTaskIntent, selectTier } from "../../../src/core/task-routing.js";

test("classifyTaskIntent recognizes architecture compliance tasks", () => {
  const result = classifyTaskIntent("check known ADRs and NFRs against the repository");

  assert.equal(result.intent, "architecture_compliance");
  assert.equal(result.tier, "tier-4-review");
  assert.ok(result.requiredCapabilities.includes("evaluate_contracts"));
  assert.ok(result.targets.includes("ADR"));
  assert.ok(result.targets.includes("NFR"));
});

test("classifyTaskIntent recognizes pattern extraction and service blueprint tasks", () => {
  const pattern = classifyTaskIntent("extract a reusable service pattern from WorkItemService");
  const scaffold = classifyTaskIntent("create service blueprint for ReminderService based on existing service");

  assert.equal(pattern.intent, "pattern_extract");
  assert.equal(pattern.tier, "tier-4-review");
  assert.equal(scaffold.intent, "service_scaffold");
  assert.equal(scaffold.tier, "tier-3-implement");
  assert.equal(selectTier("create service blueprint for ReminderService based on existing service"), "tier-3-implement");
});
