import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

function run(command, args) {
  return spawnSync(command, args, {
    encoding: "utf8",
  });
}

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, "utf8"));
}

function resolvePythonRuntime() {
  const candidates = process.platform === "win32"
    ? [
        { command: "py", args: ["-3", "--version"] },
        { command: "python", args: ["--version"] },
      ]
    : [
        { command: "python3", args: ["--version"] },
        { command: "python", args: ["--version"] },
      ];

  for (const candidate of candidates) {
    const result = run(candidate.command, candidate.args);
    if (result.status === 0) {
      return candidate.command;
    }
  }

  return null;
}

// ── Shape helpers ────────────────────────────────────────────────────────────

function assertCppSignatureShape(payload, context = "") {
  for (const [file, entry] of Object.entries(payload)) {
    const ctx = `${context}[${file}]`;
    assert.equal(entry.language, "cpp", `${ctx} language`);
    assert.ok(Array.isArray(entry.imports), `${ctx} imports is array`);
    assert.ok(Array.isArray(entry.functions), `${ctx} functions is array`);
    assert.ok(Array.isArray(entry.classes), `${ctx} classes is array`);
    assert.ok(entry.detections && typeof entry.detections === "object", `${ctx} detections is object`);

    for (const fn of entry.functions) {
      assert.ok(typeof fn.name === "string" && fn.name.length > 0, `${ctx} function.name`);
      assert.ok(typeof fn.is_method === "boolean", `${ctx} function.is_method`);
      assert.ok(typeof fn.line === "number", `${ctx} function.line`);
    }
    for (const cls of entry.classes) {
      assert.ok(typeof cls.name === "string" && cls.name.length > 0, `${ctx} class.name`);
      assert.ok(Array.isArray(cls.methods), `${ctx} class.methods`);
      assert.ok(typeof cls.line === "number", `${ctx} class.line`);
    }
  }
}

function assertPythonSignatureShape(payload, context = "") {
  for (const [file, entry] of Object.entries(payload)) {
    const ctx = `${context}[${file}]`;
    assert.equal(entry.language, "python", `${ctx} language`);
    assert.ok(Array.isArray(entry.imports), `${ctx} imports is array`);
    assert.ok(Array.isArray(entry.functions), `${ctx} functions is array`);
    assert.ok(Array.isArray(entry.classes), `${ctx} classes is array`);

    for (const fn of entry.functions) {
      assert.ok(typeof fn.name === "string" && fn.name.length > 0, `${ctx} function.name`);
      assert.ok(typeof fn.is_method === "boolean", `${ctx} function.is_method`);
      assert.ok(typeof fn.line === "number", `${ctx} function.line`);
    }
    for (const cls of entry.classes) {
      assert.ok(typeof cls.name === "string" && cls.name.length > 0, `${ctx} class.name`);
      assert.ok(Array.isArray(cls.methods), `${ctx} class.methods`);
      assert.ok(typeof cls.line === "number", `${ctx} class.line`);
    }
  }
}

// ── Tests ────────────────────────────────────────────────────────────────────

test("ast-cpp tool extracts includes, classes and detections", () => {
  const out = fs.mkdtempSync(join(tmpdir(), "cortex-cpp-ast-"));
  const outputPath = join(out, "repo_signatures_cpp.json");

  const result = run("node", [
    "src/tools/ast-cpp/index.js",
    "--repo",
    "test/fixtures/simple-cpp",
    "--out",
    outputPath,
  ]);

  assert.equal(result.status, 0, result.stderr || result.stdout);
  const payload = readJson(outputPath);

  // Structural shape validation
  assertCppSignatureShape(payload, "ast-cpp unit");

  assert.ok(payload["main.cpp"]);
  assert.ok(payload["service.hpp"]);
  assert.equal(payload["main.cpp"].detections.cli_entrypoint, true);
  assert.ok(payload["main.cpp"].imports.length >= 1);
  assert.ok(payload["service.hpp"].classes.some(item => item.name === "Service"));
  assert.ok(payload["main.cpp"].config.config_keys.some(item => item.key === "FEATURE_CPP_MODE"));
  // No function entry should have a name equal to a raw keyword
  const allFnNames = Object.values(payload).flatMap(e => e.functions.map(f => f.name));
  for (const kw of ["if", "for", "while", "int", "void", "bool", "auto"]) {
    assert.ok(!allFnNames.includes(kw), `keyword "${kw}" must not appear as a function name`);
  }
});

test("analyze pipeline produces C++ signatures and merged cpp section", { skip: !fs.existsSync("node_modules/commander") }, () => {
  const out = fs.mkdtempSync(join(tmpdir(), "cortex-analyze-cpp-"));
  const result = run("node", [
    "cli/index.js",
    "analyze",
    "test/fixtures/simple-cpp",
    "--out",
    out,
    "--no-install",
    "--skip-repomix",
  ]);

  assert.equal(result.status, 0, result.stderr || result.stdout);

  const cpp = readJson(join(out, "repo_signatures_cpp.json"));
  const merged = readJson(join(out, "repo_signatures_all.json"));
  const facts = readJson(join(out, "repo_facts.json"));

  assert.ok(Object.keys(cpp).length > 0);
  assert.ok(merged.cpp);
  assert.ok(Array.isArray(facts.facts));
  assert.ok(facts.facts.some(item => item.file === "main.cpp"));

  // Shape validation on both standalone and merged outputs
  assertCppSignatureShape(cpp, "pipeline-cpp standalone");
  assertCppSignatureShape(merged.cpp, "pipeline-cpp merged");
});

test("analyze pipeline produces Python signatures when runtime is available", { skip: !fs.existsSync("node_modules/commander") }, (t) => {
  const pythonRuntime = resolvePythonRuntime();
  if (!pythonRuntime) {
    t.skip("python runtime unavailable");
    return;
  }

  const out = fs.mkdtempSync(join(tmpdir(), "cortex-analyze-python-"));
  const result = run("node", [
    "cli/index.js",
    "analyze",
    "test/fixtures/simple-python",
    "--out",
    out,
    "--no-install",
    "--skip-repomix",
  ]);

  assert.equal(result.status, 0, result.stderr || result.stdout);

  const python = readJson(join(out, "repo_signatures_python.json"));
  const merged = readJson(join(out, "repo_signatures_all.json"));

  assert.ok(Object.keys(python).length > 0);
  assert.ok(merged.python);
  assert.ok(python["app.py"].routes.some(route => route.path === "/health"));
  assert.ok(python["service.py"].functions.some(fn => fn.is_method));

  // Shape validation on both standalone and merged outputs
  assertPythonSignatureShape(python, "pipeline-python standalone");
  assertPythonSignatureShape(merged.python, "pipeline-python merged");
});
