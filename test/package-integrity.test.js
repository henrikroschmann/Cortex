import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import pkg from "../package.json" with { type: "json" };

function run(command, args) {
  return spawnSync(command, args, {
    encoding: "utf8",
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
});

test("npm pack dry-run succeeds", () => {
  const result = run("npm", ["pack", "--dry-run"]);

  assert.equal(result.status, 0, result.stderr);
});
