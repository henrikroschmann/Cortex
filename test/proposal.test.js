import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildIndexes } from "../src/core/graph/build-indexes.js";
import { createProposalSkeleton } from "../src/core/proposal.js";

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

function makeGraphDir() {
  const root = mkdtempSync(join(tmpdir(), "cortex-proposal-"));
  const graphDir = join(root, ".cortex", "graph");
  fs.mkdirSync(graphDir, { recursive: true });
  const nodes = [
    { id: "file:src/a.ts", type: "file", file: "src/a.ts", location: { file: "src/a.ts" } },
    { id: "file:src/b.ts", type: "file", file: "src/b.ts", location: { file: "src/b.ts" } },
    { id: "symbol:a", type: "symbol", name: "a", file: "src/a.ts", location: { file: "src/a.ts" }, semantic: { role: "service" } },
    { id: "symbol:b", type: "symbol", name: "b", file: "src/b.ts", location: { file: "src/b.ts" }, semantic: { role: "service" } },
  ];
  const edges = [
    { id: "edge:contains:a", type: "contains", from: "file:src/a.ts", to: "symbol:a", confidence: 1 },
    { id: "edge:contains:b", type: "contains", from: "file:src/b.ts", to: "symbol:b", confidence: 1 },
    { id: "edge:calls", type: "calls", from: "symbol:a", to: "symbol:b", confidence: 0.9 },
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

function writeCap(path, overrides = {}) {
  writeJson(path, {
    token_id: "cap_test",
    actor: "agent:cortex-planner",
    issued_by: "human:test",
    issued_at: "2026-05-01T00:00:00.000Z",
    expires_at: "2099-01-01T00:00:00.000Z",
    grants: [
      { operation: "read", resources: ["**"] },
      { operation: "trace_impact", resources: ["**"] },
      { operation: "propose_patch", resources: ["**"] },
    ],
    verification_required: ["npm test"],
    constraints: { network: "deny", shell: "deny" },
    ...overrides,
  });
}

test("proposal skeleton includes graph and trace-impact evidence for known target", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  writeCap(capPath);

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
  });

  assert.equal(proposal.type, "evidence_first_proposal");
  assert.ok(proposal.evidence.some(item => item.type === "graph_node"));
  assert.ok(proposal.evidence.some(item => item.type === "trace_impact"));
  assert.ok(proposal.scope.includes("src/a.ts"));
  assert.ok(proposal.scope.includes("symbol:b"));
  assert.deepEqual(proposal.verification_plan, ["npm test"]);
  assert.ok(proposal.policy_context.authorization.every(item => item.allowed));
  assert.equal(proposal.policy_context.constraints.network, "deny");
});

test("proposal skeleton marks unknown targets as insufficient evidence", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  writeCap(capPath);
  const proposal = createProposalSkeleton({
    task: "change missing safely",
    target: "symbol:missing",
    graphDir,
    capabilityPath: capPath,
  });

  assert.equal(proposal.type, "insufficient_evidence");
  assert.ok(proposal.trace_impact.errors.includes("symbol not found"));
  assert.ok(proposal.assumptions.some(item => item.risk === "high"));
});

test("proposal skeleton is policy-blocked without required proposal grants", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  writeCap(capPath, { grants: [{ operation: "read", resources: ["**"] }] });

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
  });

  assert.equal(proposal.type, "policy_blocked");
  assert.ok(proposal.evidence.some(item => item.type === "authorization_denial"));
  assert.ok(proposal.policy_context.authorization.some(item => item.code === "resource_outside_capability"));
});

test("proposal directory output writes reviewable lifecycle artifacts", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  const outDir = join(root, ".cortex", "proposals");
  writeCap(capPath);

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
    outDir,
  });

  const proposalDir = join(outDir, proposal.proposal_id);
  for (const file of [
    "request.json",
    "context-pack.json",
    "evidence.json",
    "verification.json",
    "approval.json",
    "memory-update.proposed.json",
  ]) {
    assert.equal(fs.existsSync(join(proposalDir, file)), true, `${file} should exist`);
  }

  const approval = JSON.parse(fs.readFileSync(join(proposalDir, "approval.json"), "utf8"));
  assert.equal(approval.status, "pending");

  const memoryUpdate = JSON.parse(fs.readFileSync(join(proposalDir, "memory-update.proposed.json"), "utf8"));
  assert.equal(memoryUpdate.durable, false);
});
