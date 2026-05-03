import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { resolveRepoPath } from "../../src/lib/analyze-repo.js";

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    encoding: "utf8",
    ...options,
  });
}

test("resolveRepoPath supports remote repository URLs", async () => {
  const gitVersion = run("git", ["--version"]);
  if (gitVersion.status !== 0) {
    test.skip("git is required for this test");
    return;
  }

  const repoRoot = mkdtempSync(join(tmpdir(), "cortex-remote-repo-"));
  run("git", ["init", repoRoot]);
  writeFileSync(join(repoRoot, "README.md"), "# Cortex remote repo test\n");
  run("git", ["-C", repoRoot, "add", "README.md"]);
  run("git", ["-C", repoRoot, "commit", "-m", "Initial commit"]);

  const repoUrl = pathToFileURL(repoRoot).href;
  const resolved = await resolveRepoPath(repoUrl);
  assert.notEqual(resolved, repoRoot, "Remote URL should clone into a new temp directory");
  assert.ok(fs.existsSync(join(resolved, "README.md")), "Cloned repository should contain README.md");
  assert.ok(fs.existsSync(join(resolved, ".git")), "Cloned repository should include .git metadata");
});
