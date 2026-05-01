import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import pkg from "../package.json" with { type: "json" };

function run(command, args) {
  const useShell = process.platform === "win32" && command === "npm";
  const executable = useShell ? "npm" : command;
  return spawnSync(executable, args, {
    encoding: "utf8",
    shell: useShell,
    env: {
      ...process.env,
      npm_config_cache: "/tmp/cortex-npm-cache",
    },
  });
}

test("declared binaries point at existing files", () => {
  for (const path of Object.values(pkg.bin || {})) {
    assert.equal(fs.existsSync(path), true, `${path} should exist`);
  }
});

test("CLI help starts successfully when dependencies are installed", { skip: !fs.existsSync("node_modules/commander") }, () => {
  const result = run("node", ["cli/index.js", "--help"]);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Portable repo intelligence generator/);
  assert.match(result.stdout, /context/);
  assert.match(result.stdout, /propose/);
  assert.match(result.stdout, /skills/);
  assert.match(result.stdout, /memory/);
});

test("npm pack dry-run succeeds", () => {
  const result = run("npm", ["pack", "--dry-run"]);

  assert.equal(result.status, 0, result.stderr);
});

test("root package import exposes library APIs without running CLI", { skip: !fs.existsSync("node_modules/execa") }, () => {
  const result = run("node", [
    "--input-type=module",
    "-e",
    "const m = await import('@cortex/cortex'); console.log([typeof m.analyzeRepo, typeof m.buildContextPack, typeof m.createProposalSkeleton].join(','));",
  ]);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "function,function,function");
});

test("core and tools package exports are importable", { skip: !fs.existsSync("node_modules/execa") }, () => {
  const result = run("node", [
    "--input-type=module",
    "-e",
    "const core = await import('@cortex/cortex/core'); const tools = await import('@cortex/cortex/tools'); console.log([typeof core.buildContextPack, typeof core.createProposalSkeleton, typeof core.buildTaskEnvelope, typeof core.listSkills, typeof tools.traceImpact].join(','));",
  ]);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "function,function,function,function,function");
});
