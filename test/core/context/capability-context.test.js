import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildIndexes } from "../../../src/core/graph/build-indexes.js";
import { buildContextPack } from "../../../src/core/context-pack.js";

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

function makeGraphDir() {
  const root = mkdtempSync(join(tmpdir(), "cortex-context-"));
  const graphDir = join(root, ".cortex", "graph");
  fs.mkdirSync(graphDir, { recursive: true });
  const nodes = [
    { id: "file:src/service.ts", type: "file", file: "src/service.ts", location: { file: "src/service.ts" } },
    { id: "file:src/secret.ts", type: "file", file: "src/secret.ts", location: { file: "src/secret.ts" } },
    { id: "symbol:service.handle", type: "symbol", name: "service.handle", file: "src/service.ts", location: { file: "src/service.ts" }, semantic: { role: "service" } },
  ];
  const edges = [
    { id: "edge:contains", type: "contains", from: "file:src/service.ts", to: "symbol:service.handle", confidence: 1 },
  ];
  writeJson(join(graphDir, "nodes.json"), nodes);
  writeJson(join(graphDir, "edges.json"), edges);
  writeJson(join(graphDir, "indexes.json"), buildIndexes(nodes, edges));
  writeJson(join(graphDir, "manifest.json"), {
    version: "graph-v1",
    commit: "unknown",
    generatedAtUtc: "2026-05-01T00:00:00.000Z",
    dirty: false,
    dirtyNodes: [],
  });
  return { root, graphDir };
}

function token(overrides = {}) {
  return {
    token_id: "cap_test",
    actor: "agent:cortex-planner",
    issued_by: "human:test",
    issued_at: "2026-05-01T00:00:00.000Z",
    expires_at: "2099-01-01T00:00:00.000Z",
    grants: [{ operation: "read", resources: ["file:src/**", "symbol:*", "memory:*"] }],
    constraints: { denied_paths: ["**/secret.ts"] },
    verification_required: ["npm test"],
    human_approval_required: true,
    ...overrides,
  };
}

test("context pack denies all reads without a capability token", () => {
  const { graphDir } = makeGraphDir();
  const pack = buildContextPack({ task: "update service", graphDir });

  assert.deepEqual(pack.included.files, []);
  assert.equal(pack.excluded.outside_capability.length, 3);
});

test("context pack denies expired capability tokens", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "expired.json");
  writeJson(capPath, token({ expires_at: "2020-01-01T00:00:00.000Z" }));

  const pack = buildContextPack({ task: "update service", graphDir, capabilityPath: capPath });

  assert.equal(pack.included.graph_nodes.length, 0);
  assert.ok(pack.excluded.outside_capability.every(item => item.reason === "capability token expired"));
  assert.ok(pack.excluded.outside_capability.every(item => item.code === "capability_token_expired"));
});

test("context pack includes allowed resources and records denied paths in audit log", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  const out = join(root, ".cortex", "context", "ctx.json");
  writeJson(capPath, token());

  const pack = buildContextPack({ task: "update service", graphDir, capabilityPath: capPath, out });

  assert.ok(pack.included.files.includes("src/service.ts"));
  assert.ok(pack.included.symbols.some(symbol => symbol.id === "symbol:service.handle"));
  assert.ok(pack.excluded.denied_by_policy.some(item => item.node_id === "file:src/secret.ts"));
  assert.equal(fs.existsSync(out), true);
  assert.equal(fs.existsSync(join(root, ".cortex", "context", "authorization-audit.jsonl")), true);
  assert.ok(pack.audit.some(entry => entry.allowed === true));
  assert.ok(pack.audit.some(entry => entry.allowed === false));
  assert.ok(pack.audit.every(entry => entry.context_pack_id === pack.context_pack_id));
  assert.ok(pack.audit.every(entry => entry.code));
  assert.ok(pack.included.artifacts.every(entry => entry.access === "available_if_authorized"));
});
