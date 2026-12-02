import test from "node:test";
import assert from "node:assert/strict";
import { getContextWindowProfile, resolveBudgetWindow } from "../../../src/core/context/runtime-profiles.js";
test("local inference profiles reserve output and tool tokens",()=>{
  assert.equal(getContextWindowProfile("local-96k").usableInputTokens,81920);
  assert.equal(getContextWindowProfile("local-175k").usableInputTokens,147000);
  assert.equal(resolveBudgetWindow({modelProfile:"local-175k",budgetTokens:200000}).effectiveBudgetTokens,147000);
  assert.ok(resolveBudgetWindow({modelProfile:"unknown"}).warnings.some(x=>x.includes("Unknown context profile")));
});
