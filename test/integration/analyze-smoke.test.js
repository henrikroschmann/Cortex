import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateGraph } from "../../src/core/graph/validate-graph.js";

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

test("cortex analyze smoke test writes core artifacts and valid graph", { skip: !fs.existsSync("node_modules/commander") }, () => {
  const out = mkdtempSync(join(tmpdir(), "cortex-analyze-smoke-"));
  const result = run("node", [
    "cli/index.js",
    "analyze",
    "test/fixtures/simple-ts",
    "--out",
    out,
    "--no-install",
    "--skip-repomix",
  ]);

  assert.equal(result.status, 0, result.stderr || result.stdout);

  const required = [
    "manifest.json",
    "repo-full.xml",
    "repo-compressed.xml",
    "repo_signatures_ts.json",
    "repo_signatures_python.json",
    "repo_signatures_cpp.json",
    "repo_signatures_all.json",
    "repo_facts.json",
    "repo_entrypoints.json",
    "repo_relations.json",
    "repo_index.json",
    "repo_architecture.md",
    "repo_map.json",
    "repo_map.compact.md",
    "repo_symbols_ranked.json",
    "repo_symbol_edges.json",
    "token-ledger.json",
    "token-hotspots.json",
    "context-budget-report.md",
    "graph/nodes.json",
    "graph/edges.json",
    "graph/facts.json",
    "graph/indexes.json",
    "graph/manifest.json",
  ];

  for (const file of required) {
    assert.equal(fs.existsSync(join(out, file)), true, `${file} should exist`);
  }

  const graph = {
    nodes: readJson(join(out, "graph", "nodes.json")),
    edges: readJson(join(out, "graph", "edges.json")),
    indexes: readJson(join(out, "graph", "indexes.json")),
  };
  const validation = validateGraph(graph);
  assert.equal(validation.valid, true, JSON.stringify(validation.errors, null, 2));

  const manifest = readJson(join(out, "manifest.json"));
  assert.equal(manifest.artifacts.manifest.sizeBytes,fs.statSync(join(out,"manifest.json")).size);
  assert.equal(manifest.artifacts.manifest.estimatedTokens,Math.ceil(manifest.artifacts.manifest.sizeBytes/4));
  assert.ok(manifest.contextTiers["tier-1-orient"]);
  assert.ok(manifest.contextTiers["tier-5-full"]);
  assert.equal(typeof manifest.contextTiers["tier-1-orient"].sizeBytes, "number");
  assert.equal(typeof manifest.contextTiers["tier-1-orient"].budget.estimatedTokens, "number");
  assert.equal(typeof manifest.contextTiers["tier-5-full"].budget.safeOnLocalLlm, "boolean");
  assert.equal(manifest.contextTiers["tier-2-navigate"].artifacts.includes("repoMapCompact"), true);
  assert.equal(typeof manifest.repoMapArtifacts.repoMap, "string");
  assert.equal(typeof manifest.tokenArtifacts.tokenLedger, "string");
  assert.ok(manifest.artifacts.graphNodes.path.endsWith("graph/nodes.json"));
});
