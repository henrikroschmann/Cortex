import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import pkg from "../../package.json" with { type: "json" };
import { spawnSync } from "node:child_process";
import { createProgram } from "../../src/cli.mjs";

test("declared binaries point at existing files", () => {
  for (const path of Object.values(pkg.bin || {})) {
    assert.equal(fs.existsSync(path), true, `${path} should exist`);
  }
});

test("CLI help starts successfully when dependencies are installed", { skip: !fs.existsSync("node_modules/commander") }, () => {
  const help = createProgram().helpInformation();
  assert.match(help, /Portable repo intelligence generator/);
  assert.match(help, /context/);
  assert.match(help, /propose/);
  assert.match(help, /skills/);
  assert.match(help, /memory/);
  assert.match(help, /patch/);
  assert.match(help, /eval/);
});

test("npm pack dry-run succeeds", () => {
  const result = spawnSync("npm", ["pack", "--dry-run"], {
    encoding: "utf8",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      npm_config_cache: "/tmp/cortex-npm-cache",
    },
  });

  assert.equal(result.status, 0, result.stderr);
});

test("npm pack dry-run excludes local validation examples", () => {
  const result = spawnSync("npm", ["pack", "--dry-run", "--json"], {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
    shell: process.platform === "win32",
    env: {
      ...process.env,
      npm_config_cache: "/tmp/cortex-npm-cache",
    },
  });

  if (result.error?.code === "EPERM") return;

  assert.equal(result.status, 0, result.stderr);
  const jsonStart = result.stdout.search(/\[\s*\{/);
  assert.notEqual(jsonStart, -1, result.stdout);
  const [pack] = JSON.parse(result.stdout.slice(jsonStart));
  const files = pack.files.map(file => file.path);
  assert.equal(files.some(file => file.startsWith("examples/")), false);
  assert.equal(files.includes("build/scripts/build-csharp.js"), true);
});

test("package file allowlist excludes non-runtime docs", () => {
  assert.ok(!pkg.files.includes("examples"));
  assert.ok(pkg.files.includes("!examples"));
  assert.ok(pkg.files.includes("!test"));
  assert.ok(pkg.files.includes("!docs/raw-sources"));
  assert.ok(pkg.files.includes("!docs/target"));
  assert.ok(pkg.files.includes("!docs/deprecated"));
  assert.ok(pkg.files.includes("!docs/research"));
});

test("root package import exposes library APIs without running CLI", { skip: !fs.existsSync("node_modules/execa") }, async () => {
  const root = await import("@henrikroschmann/cortex");
  assert.equal([typeof root.analyzeRepo, typeof root.buildContextPack, typeof root.createProposalSkeleton].join(","), "function,function,function");
});

test("core and tools package exports are importable", { skip: !fs.existsSync("node_modules/execa") }, async () => {
  const core = await import("@henrikroschmann/cortex/core");
  const tools = await import("@henrikroschmann/cortex/tools");
  assert.equal([typeof core.buildContextPack, typeof core.createProposalSkeleton, typeof core.buildTaskEnvelope, typeof core.listSkills, typeof tools.traceImpact].join(","), "function,function,function,function,function");
});
