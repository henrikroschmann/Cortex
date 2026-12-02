import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { getCurrentCommit, getWorktreeStatus, isManifestFresh } from "../../src/core/repo-state.js";

test("same HEAD is insufficient when tracked or untracked sources change", t => {
  const root = mkdtempSync(join(tmpdir(), "cortex-fresh-"));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const git = (...args) => execFileSync("git", ["-C", root, ...args], {stdio: "ignore"});
  git("init");
  writeFileSync(join(root, "source.js"), "export const n = 1;");
  git("add", "source.js");
  git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", "baseline");
  mkdirSync(join(root, ".cortex"));
  const manifest = join(root, ".cortex", "manifest.json");
  writeFileSync(manifest, JSON.stringify({commit: getCurrentCommit(root)}));
  assert.equal(getWorktreeStatus(root), "clean");
  assert.equal(isManifestFresh(manifest, root), true);
  writeFileSync(join(root, "source.js"), "export const n = 2;");
  assert.equal(isManifestFresh(manifest, root), false);
  git("checkout", "--", "source.js");
  writeFileSync(join(root, "new.js"), "export const extra = 1;");
  assert.equal(isManifestFresh(manifest, root), false);
});
