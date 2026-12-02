import test from "node:test";
import assert from "node:assert/strict";
import { rankMemory } from "../../../src/core/memory/retrieval.js";
test("rank relevant authorized observations first and cap retrieval",()=>{
  const entries=[{id:"a",claim:"Use retry policy",scope:["src/retry.ts"]},{id:"b",claim:"Check idempotency before retry",scope:["src/consumer.ts"]}];
  assert.equal(rankMemory(entries,{query:"idempotency retry",limit:1})[0].id,"b");
  assert.throws(()=>rankMemory(entries,{limit:0}));
});
