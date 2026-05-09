import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

function run(args) {
  return spawnSync("node", ["cli/index.js", ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      npm_config_cache: "/tmp/cortex-npm-cache",
    },
  });
}

test("context and token CLI commands use the budget engine", { skip: !fs.existsSync("node_modules/commander") }, () => {
  const out = mkdtempSync(join(tmpdir(), "cortex-context-cli-"));
  const analyze = run([
    "analyze",
    "test/fixtures/simple-ts",
    "--out",
    out,
    "--no-install",
    "--skip-repomix",
  ]);
  assert.equal(analyze.status, 0, analyze.stderr || analyze.stdout);

  const select = run([
    "context",
    "select",
    "map service relationships",
    "--repo",
    "test/fixtures/simple-ts",
    "--brain",
    out,
    "--profile",
    "local-32k",
    "--budget",
    "8000",
  ]);
  assert.equal(select.status, 0, select.stderr || select.stdout);
  assert.match(select.stdout, /selectedContextPlan/);
  const selectResult = JSON.parse(select.stdout);
  assert.ok(selectResult.selectedContextPlan.strategyReason);
  assert.ok(selectResult.selectedContextPlan.escalation);
  assert.ok(selectResult.selectedContextPlan.repomixDecision);

  const tieredAnalyze = run([
    "analyze",
    "test/fixtures/simple-ts",
    "--out",
    out,
    "--no-install",
    "--skip-repomix",
    "--tier",
    "review service relationships",
    "--format",
    "json",
  ]);
  assert.equal(tieredAnalyze.status, 0, tieredAnalyze.stderr || tieredAnalyze.stdout);
  assert.match(tieredAnalyze.stdout, /repomixDecision/);

  const tokens = run([
    "tokens",
    "report",
    "--repo",
    "test/fixtures/simple-ts",
    "--out",
    out,
  ]);
  assert.equal(tokens.status, 0, tokens.stderr || tokens.stdout);
  assert.match(tokens.stdout, /ledger/);
  assert.match(tokens.stdout, /hotspots/);

  const audit = run([
    "context",
    "audit",
    "--repo",
    "test/fixtures/simple-ts",
    "--brain",
    out,
  ]);
  assert.equal(audit.status, 0, audit.stderr || audit.stdout);
  assert.match(audit.stdout, /findings/);
});
