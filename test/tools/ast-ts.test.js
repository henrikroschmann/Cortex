import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

function writeFile(path, contents) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, contents);
}

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, "utf8"));
}

test("TS AST ignores dependency and generated directories before loading files", { skip: !fs.existsSync("node_modules/ts-morph") }, () => {
  const repo = mkdtempSync(join(tmpdir(), "cortex-ast-ts-repo-"));
  const out = join(repo, ".cortex", "repo_signatures_ts.json");

  writeFile(join(repo, "src", "index.ts"), "export function app() { return fetch('/api/health'); }\n");
  writeFile(join(repo, "node_modules", "huge-package", "index.ts"), "export function vendorOnly() {}\n");
  writeFile(join(repo, "dist", "bundle.js"), "exports.generatedOnly = true;\n");

  const result = spawnSync("node", [
    "src/tools/ast-ts/index.js",
    "--repo",
    repo,
    "--out",
    out,
  ], {
    encoding: "utf8",
  });

  assert.equal(result.status, 0, result.stderr || result.stdout);

  const signatures = readJson(out);
  assert.deepEqual(Object.keys(signatures), ["src/index.ts"]);
  assert.equal(signatures["src/index.ts"].functions[0].name, "app");
});

test("flag extraction distinguishes explicit flag APIs from test names and log messages", {skip:!fs.existsSync("node_modules/ts-morph")}, t=>{
 const repo=mkdtempSync(join(tmpdir(),"cortex-flag-fixture-"));t.after(()=>fs.rmSync(repo,{recursive:true,force:true}));
 const out=join(repo,".cortex","ast.json");
 writeFile(join(repo,"feature.test.ts"),[
  'test("shows feature flag when enabled",()=>{});',
  'console.log("feature-flag-text");',
  'isFeatureEnabled("synthetic-feature");',
  'isFeatureEnabled("not a real key");'
 ].join("\n"));
 const result=spawnSync("node",["src/tools/ast-ts/index.js","--repo",repo,"--out",out],{encoding:"utf8"});
 assert.equal(result.status,0,result.stderr||result.stdout);
 assert.deepEqual(readJson(out)["feature.test.ts"].config.featureFlags.map(x=>x.key),["synthetic-feature"]);
});
