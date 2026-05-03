import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildContextPack } from "../../src/core/context-pack.js";
import { createProposalSkeleton } from "../../src/core/proposal.js";
import { traceImpact } from "../../src/tools/trace-impact/index.js";

function run(command, args) {
  return spawnSync(command, args, {
    encoding: "utf8",
    env: {
      ...process.env,
      npm_config_cache: "/tmp/cortex-npm-cache",
    },
  });
}

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, "utf8"));
}

function copyCapability(source, destination) {
  fs.mkdirSync(join(destination, "capabilities"), { recursive: true });
  const target = join(destination, "capabilities", source);
  fs.copyFileSync(join("examples", "task-service", "capabilities", source), target);
  return target;
}

test("task-service example supports the v0.1.1 preview workflow", { skip: !fs.existsSync("node_modules/commander") }, () => {
  const out = mkdtempSync(join(tmpdir(), "cortex-task-service-example-"));
  const analyze = run("node", [
    "cli/index.js",
    "analyze",
    "examples/task-service",
    "--out",
    out,
    "--no-install",
    "--skip-repomix",
  ]);

  assert.equal(analyze.status, 0, analyze.stderr || analyze.stdout);

  const graphDir = join(out, "graph");
  const graph = {
    nodes: readJson(join(graphDir, "nodes.json")),
    edges: readJson(join(graphDir, "edges.json")),
    indexes: readJson(join(graphDir, "indexes.json")),
  };
  const target = "typescript:src/domain/task-service.ts:completeTask";
  assert.ok(graph.indexes.nodesById[target], `${target} should exist`);

  const trace = traceImpact(graph, target, { direction: "both" });
  assert.equal(trace.errors.length, 0, trace.errors.join("\n"));
  assert.ok(trace.requiredContext.length > 0);

  const fullCap = copyCapability("planner-full.json", out);
  const readOnlyCap = copyCapability("read-only.json", out);
  const context = buildContextPack({
    task: "change task completion behavior",
    graphDir,
    capabilityPath: fullCap,
    out: join(out, "context", "task-change.json"),
  });
  assert.ok(context.included.files.includes("src/domain/task-service.ts"));

  const blocked = createProposalSkeleton({
    task: "change task completion behavior",
    target,
    graphDir,
    capabilityPath: readOnlyCap,
    outDir: join(out, "proposals"),
  });
  assert.equal(blocked.type, "policy_blocked");

  const proposal = createProposalSkeleton({
    task: "change task completion behavior",
    target,
    graphDir,
    capabilityPath: fullCap,
    outDir: join(out, "proposals"),
  });
  assert.equal(proposal.type, "evidence_first_proposal");

  for (const file of [
    "request.json",
    "context-pack.json",
    "evidence.json",
    "verification.json",
    "approval.json",
    "memory-update.proposed.json",
  ]) {
    assert.equal(fs.existsSync(join(out, "proposals", proposal.proposal_id, file)), true, `${file} should exist`);
  }
});
