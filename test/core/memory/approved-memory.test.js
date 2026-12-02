import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { acceptMemory, invalidateMemoryEntry, listMemory, rejectMemory, reviewMemory } from "../../../src/core/approved-memory.js";
import { buildIndexes } from "../../../src/core/graph/build-indexes.js";
import { buildContextPack } from "../../../src/core/context-pack.js";
import { execFileSync } from "node:child_process";
import { captureSubject, evidenceBinding, digest } from "../../../src/core/proposals/subject.js";

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

function makeProposal(root, proposalId = "prop_test", approval = { status: "pending_scope" }, verification = { status: "not_run" }) {
  const dir = join(root, ".cortex", "proposals", proposalId);
  writeJson(join(dir, "request.json"), { proposal_id: proposalId, task: "change service" });
  writeJson(join(dir, "approval.json"), { proposal_id: proposalId, ...approval });
  writeJson(join(dir, "verification.json"), { proposal_id: proposalId, plan: ["npm test"], ...verification });
  writeJson(join(dir, "memory-update.proposed.json"), {
    proposal_id: proposalId,
    status: "proposed",
    durable: false,
    entries: [{
      id: "mem_test",
      type: "accepted_pattern",
      claim: "Service changes require focused tests.",
      scope: ["src/service.ts"],
      source_proposal: proposalId,
      confidence: "high",
      review_after: "2000-01-01T00:00:00.000Z",
      invalidates_when: ["service contract changes"],
    }],
  });
  if (approval.status === "approved" && verification.status === "pass") {
    execFileSync("git", ["-C", root, "init", "-q"]);
    execFileSync("git", ["-C", root, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--allow-empty", "-qm", "fixture"]);
    const request = JSON.parse(fs.readFileSync(join(dir,"request.json"),"utf8"));
    const memory = JSON.parse(fs.readFileSync(join(dir,"memory-update.proposed.json"),"utf8"));
    const plan = ["npm test"];
    const subject = captureSubject(root);
    // Synthetic bound evidence fixture, not an actual npm test execution.
    writeJson(join(dir,"verification-result.json"), {status:"pass",results:[{command:"npm test",status:0,outcome:"passed"}],binding:evidenceBinding({before:subject,after:subject,plan,token:{}})});
    writeJson(join(dir,"approval.json"), {proposal_id:proposalId,...approval,scope_digest:digest({request,plan,memory})});
  }
  return dir;
}

function makeGraphDir(root) {
  const graphDir = join(root, ".cortex", "graph");
  fs.mkdirSync(graphDir, { recursive: true });
  const nodes = [
    { id: "file:src/service.ts", type: "file", file: "src/service.ts", location: { file: "src/service.ts" } },
    { id: "symbol:service.handle", type: "symbol", name: "service.handle", file: "src/service.ts", location: { file: "src/service.ts" } },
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
  return graphDir;
}

function writeCap(path) {
  writeJson(path, {
    token_id: "cap_test",
    actor: "agent:cortex-planner",
    issued_by: "human:test",
    issued_at: "2026-05-01T00:00:00.000Z",
    expires_at: "2099-01-01T00:00:00.000Z",
    grants: [
      { operation: "read", resources: ["file:src/**", "symbol:*", "memory:*"] },
      { operation: "memory:write", resources: ["**", "memory:*", "proposal:*"] },
    ],
  });
}

test("accepting memory requires explicit proposal approval", () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-memory-"));
  const capPath = join(root, "cap.json");
  writeCap(capPath);
  makeProposal(root);

  assert.throws(() => acceptMemory({
    proposalId: "prop_test",
    proposalsDir: join(root, ".cortex", "proposals"),
    memoryDir: join(root, ".cortex", "memory"),
    capabilityPath: capPath,
  }), /not explicitly approved/);
});

test("accepting approved proposal writes durable memory", () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-memory-"));
  const capPath = join(root, "cap.json");
  writeCap(capPath);
  makeProposal(
    root,
    "prop_test",
    { status: "approved", decision: "approved", decision_id: "approval_test", memory_update_allowed: true },
    { status: "pass" },
  );

  const result = acceptMemory({
    proposalId: "prop_test",
    proposalsDir: join(root, ".cortex", "proposals"),
    memoryDir: join(root, ".cortex", "memory"),
    capabilityPath: capPath,
  });

  assert.equal(result.accepted, true);
  const listed = listMemory({ memoryDir: join(root, ".cortex", "memory") });
  assert.equal(listed.accepted.length, 1);
  assert.equal(listed.accepted[0].human_decision, "approval_test");
});

test("rejecting proposal records rejection without accepted memory", () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-memory-"));
  const capPath = join(root, "cap.json");
  writeCap(capPath);
  makeProposal(root);

  const result = rejectMemory({
    proposalId: "prop_test",
    proposalsDir: join(root, ".cortex", "proposals"),
    memoryDir: join(root, ".cortex", "memory"),
    capabilityPath: capPath,
  });

  assert.equal(result.rejected, true);
  const listed = listMemory({ memoryDir: join(root, ".cortex", "memory") });
  assert.equal(listed.accepted.length, 0);
  assert.equal(listed.rejected.length, 1);
});

test("context packs include scoped approved memory only when authorized", () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-memory-"));
  const capPath = join(root, "cap.json");
  writeCap(capPath);
  makeProposal(
    root,
    "prop_test",
    { status: "approved", decision: "approved", decision_id: "approval_test", memory_update_allowed: true },
    { status: "pass" },
  );
  acceptMemory({
    proposalId: "prop_test",
    proposalsDir: join(root, ".cortex", "proposals"),
    memoryDir: join(root, ".cortex", "memory"),
    capabilityPath: capPath,
  });
  const graphDir = makeGraphDir(root);

  const pack = buildContextPack({
    task: "change service",
    graphDir,
    capabilityPath: capPath,
    memoryDir: join(root, ".cortex", "memory"),
  });

  assert.equal(pack.included.memory.length, 1);
  assert.equal(pack.included.memory[0].review_state, "review_due");
});

test("memory review reports invalidated entries", () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-memory-"));
  const capPath = join(root, "cap.json");
  writeCap(capPath);
  makeProposal(
    root,
    "prop_test",
    { status: "approved", decision: "approved", decision_id: "approval_test", memory_update_allowed: true },
    { status: "pass" },
  );
  acceptMemory({
    proposalId: "prop_test",
    proposalsDir: join(root, ".cortex", "proposals"),
    memoryDir: join(root, ".cortex", "memory"),
    capabilityPath: capPath,
  });
  invalidateMemoryEntry({
    entryId: "mem_test",
    memoryDir: join(root, ".cortex", "memory"),
    capabilityPath: capPath,
  });

  const review = reviewMemory({ memoryDir: join(root, ".cortex", "memory") });
  assert.equal(review.entries[0].review_state, "invalidated");
  assert.equal(review.summary.invalidated, 1);
  const listed = listMemory({ memoryDir: join(root, ".cortex", "memory") });
  assert.ok(listed.audit.length >= 3);
});
