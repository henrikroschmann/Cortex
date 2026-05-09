import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildContextPack } from "../../../src/core/context-pack.js";
import { buildIndexes } from "../../../src/core/graph/build-indexes.js";
import { refreshMemory } from "../../../src/core/approved-memory.js";
import { createProposalSkeleton } from "../../../src/core/proposal.js";
import { validatePatch } from "../../../src/core/patch-validation.js";
import { runEvaluationSuite } from "../../../src/core/eval-harness.js";
import { checkArchitectureCompliance } from "../../../src/core/compliance.js";

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

function appendJsonl(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.appendFileSync(path, `${JSON.stringify(value)}\n`);
}

function makeGraph(root) {
  const graphDir = join(root, ".cortex", "graph");
  const nodes = [
    { id: "file:src/a.ts", type: "file", file: "src/a.ts", location: { file: "src/a.ts" } },
    { id: "symbol:a", type: "symbol", name: "a", file: "src/a.ts", location: { file: "src/a.ts" }, semantic: { role: "service" } },
  ];
  const edges = [
    { id: "edge:contains:a", type: "contains", from: "file:src/a.ts", to: "symbol:a", confidence: 1 },
  ];
  writeJson(join(graphDir, "nodes.json"), nodes);
  writeJson(join(graphDir, "edges.json"), edges);
  writeJson(join(graphDir, "indexes.json"), buildIndexes(nodes, edges));
  writeJson(join(graphDir, "manifest.json"), { version: "graph-v1", dirty: false, stale: false });
  writeJson(join(graphDir, "facts.json"), {
    version: "architecture-facts-v2",
    facts: [
      {
        id: "fact:event.publish:1",
        type: "event.publish",
        object: "AChanged",
        file: "src/a.ts",
        confidence: 0.9,
        evidenceText: "publish AChanged",
        attributes: {},
      },
    ],
  });
  return graphDir;
}

function writeCap(path, resources = ["**"]) {
  writeJson(path, {
    token_id: "cap_test",
    actor: "agent:cortex-planner",
    issued_by: "human:test",
    issued_at: "2026-05-01T00:00:00.000Z",
    expires_at: "2099-01-01T00:00:00.000Z",
    grants: [
      { operation: "read", resources: ["**", "memory:*"] },
      { operation: "trace_impact", resources: ["**"] },
      { operation: "propose_patch", resources },
      { operation: "memory:write", resources: ["**", "memory:*", "proposal:*"] },
    ],
    constraints: { shell: "allow", denied_paths: ["secrets/**"] },
  });
}

test("patch validation blocks outside scope and flags review-required changes", () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-patch-validation-"));
  const graphDir = makeGraph(root);
  const capPath = join(root, "cap.json");
  writeCap(capPath, ["file:src/a.ts", "file:package.json"]);
  const proposal = createProposalSkeleton({
    task: "change a",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
    outDir: join(root, ".cortex", "proposals"),
  });

  const goodDiff = join(root, "good.diff");
  fs.writeFileSync(goodDiff, "diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1 +1 @@\n-old\n+new\n");
  const good = validatePatch({
    proposalsDir: join(root, ".cortex", "proposals"),
    proposalId: proposal.proposal_id,
    diff: goodDiff,
    capabilityPath: capPath,
  });
  assert.equal(good.status, "pass");

  const badDiff = join(root, "bad.diff");
  fs.writeFileSync(badDiff, [
    "diff --git a/test/a.test.ts b/test/a.test.ts",
    "deleted file mode 100644",
    "--- a/test/a.test.ts",
    "+++ /dev/null",
    "diff --git a/package.json b/package.json",
    "--- a/package.json",
    "+++ b/package.json",
    "@@ -1 +1 @@",
    "-{}",
    "+{}",
    "",
  ].join("\n"));
  const bad = validatePatch({
    proposalsDir: join(root, ".cortex", "proposals"),
    proposalId: proposal.proposal_id,
    diff: badDiff,
    capabilityPath: capPath,
  });
  assert.equal(bad.status, "blocked");
  assert.ok(bad.findings.some(item => item.code === "test_deletion"));
  assert.ok(bad.findings.some(item => item.code === "dependency_change_requires_review"));
});

test("memory refresh marks stale memory and context packs exclude it", () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-memory-refresh-"));
  const graphDir = makeGraph(root);
  const memoryDir = join(root, ".cortex", "memory");
  const capPath = join(root, "cap.json");
  writeCap(capPath);
  appendJsonl(join(memoryDir, "accepted-memory.jsonl"), {
    id: "mem_missing",
    type: "proposal_outcome",
    scope: ["src/missing.ts"],
    claim: "Missing file should be stale.",
    source_proposal: "prop_missing",
    created_at: "2026-05-01T00:00:00.000Z",
    review_after: "2000-01-01T00:00:00.000Z",
  });

  const refresh = refreshMemory({ memoryDir, graphDir });
  assert.equal(refresh.summary.stale, 1);
  assert.equal(refresh.entries[0].id, "mem_missing");

  const pack = buildContextPack({
    task: "review stale memory",
    graphDir,
    capabilityPath: capPath,
    memoryDir,
  });
  assert.equal(pack.included.memory.length, 0);
  assert.equal(pack.excluded.memory[0].code, "memory_stale");
  assert.equal(pack.included.memory_warnings.length, 1);
});

test("compliance check uses v2 detector results", () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-compliance-v2-"));
  const graphDir = makeGraph(root);
  fs.mkdirSync(join(root, "docs", "decisions"), { recursive: true });
  fs.writeFileSync(join(root, "docs", "decisions", "ADR-0001.md"), "---\ndetectors:\n  - event-publisher-requires-outbox\n---\n# ADR\n\n- Events must use outbox.\n");

  const report = checkArchitectureCompliance({ repo: root, adrDir: "docs/decisions", graphDir });
  assert.equal(report.status, "violations_found");
  assert.equal(report.detector_results[0].version, "2.0.0");
  assert.equal(report.summary.detectorFail, 1);
});

test("evaluation harness runs golden task files", async () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-eval-"));
  makeGraph(root);
  writeCap(join(root, "cap.json"));
  const suite = join(root, "suite");
  writeJson(join(suite, "context.json"), {
    id: "context-pack-smoke",
    type: "context",
    repo: "..",
    task: "load context",
    graph: ".cortex/graph",
    capability: "cap.json",
    expect: { minFiles: 1 },
  });

  const result = await runEvaluationSuite({ suiteDir: suite, out: join(root, ".cortex", "eval", "results.json") });
  assert.equal(result.summary.total, 1);
  assert.equal(result.summary.failed, 0);
  assert.equal(fs.existsSync(join(root, ".cortex", "eval", "results.json")), true);
  assert.equal(fs.existsSync(join(root, ".cortex", "eval", "scorecard.md")), true);
});
