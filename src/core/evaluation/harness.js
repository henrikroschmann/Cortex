import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { buildContextPack } from "../context/pack.js";
import { checkArchitectureCompliance } from "../compliance/check.js";
import { createFeaturePlan } from "../planning/feature-plan.js";
import { createServiceBlueprint } from "../patterns/index.js";
import { traceImpact } from "../../tools/trace-impact/index.js";
import { readGraphDir } from "../graph/read-graph-dir.js";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2));
}

function suiteFiles(suiteDir) {
  return readdirSync(suiteDir)
    .filter(file => file.endsWith(".json"))
    .map(file => join(suiteDir, file))
    .sort();
}

function compare(actual, expected = {}) {
  const checks = [];
  const add = (name, pass, actualValue, expectedValue) => checks.push({ name, pass, actual: actualValue, expected: expectedValue });

  if (expected.status !== undefined) add("status", actual.status === expected.status, actual.status, expected.status);
  if (expected.minEvidence !== undefined) add("minEvidence", (actual.evidence?.length || actual.detector_results?.flatMap(r => r.evidence || []).length || 0) >= expected.minEvidence, actual.evidence?.length || 0, expected.minEvidence);
  if (expected.maxUnknownRate !== undefined && actual.summary?.total) {
    const unknown = actual.summary.unknown ?? actual.summary.detectorUnknown ?? 0;
    add("maxUnknownRate", unknown / actual.summary.total <= expected.maxUnknownRate, unknown / actual.summary.total, expected.maxUnknownRate);
  }
  if (expected.minFiles !== undefined) add("minFiles", (actual.filesToModify?.length || actual.included?.files?.length || 0) >= expected.minFiles, actual.filesToModify?.length || actual.included?.files?.length || 0, expected.minFiles);
  if (expected.risk !== undefined) add("risk", actual.risk === expected.risk || actual.affectedGraph?.risk === expected.risk, actual.risk || actual.affectedGraph?.risk, expected.risk);

  return checks.length === 0 ? [{ name: "task-ran", pass: true }] : checks;
}

function runTask(task, suiteRoot) {
  const started = Date.now();
  const repo = resolve(suiteRoot, task.repo || ".");
  let actual;

  if (task.type === "trace-impact") {
    actual = traceImpact(readGraphDir(resolve(repo, task.graph || ".cortex/graph")), task.target, task.options || {});
  } else if (task.type === "context") {
    actual = buildContextPack({
      task: task.task || task.name,
      graphDir: resolve(repo, task.graph || ".cortex/graph"),
      capabilityPath: task.capability ? resolve(repo, task.capability) : undefined,
      memoryDir: task.memory ? resolve(repo, task.memory) : undefined,
    });
  } else if (task.type === "compliance") {
    actual = checkArchitectureCompliance({
      repo,
      adrDir: task.adr || "docs/decisions",
      nfrDir: task.nfr,
      graphDir: task.graph || ".cortex/graph",
      out: task.out || ".cortex/eval/compliance.json",
    });
  } else if (task.type === "feature-plan") {
    actual = createFeaturePlan({
      task: task.task || task.name,
      target: task.target,
      graphDir: resolve(repo, task.graph || ".cortex/graph"),
      patternsDir: resolve(repo, task.patterns || ".cortex/patterns"),
      complianceReport: resolve(repo, task.compliance || ".cortex/reports/architecture-compliance.json"),
      out: resolve(repo, task.out || ".cortex/eval/feature-plan.json"),
    });
  } else if (task.type === "service-blueprint") {
    actual = createServiceBlueprint({
      name: task.service,
      fromPattern: resolve(repo, task.pattern),
      generateTasks: task.generateTasks === true,
      out: resolve(repo, task.out || ".cortex/eval/service-blueprint.json"),
    });
  } else {
    throw new Error(`unknown eval task type: ${task.type}`);
  }

  const checks = compare(actual, task.expect || {});
  const pass = checks.every(check => check.pass);
  return {
    id: task.id || task.name,
    type: task.type,
    pass,
    duration_ms: Date.now() - started,
    checks,
    metrics: {
      evidence_count: actual.evidence?.length || actual.detector_results?.flatMap(item => item.evidence || []).length || 0,
      unknown_count: actual.summary?.unknown ?? actual.summary?.detectorUnknown ?? 0,
      touched_files: actual.filesToModify?.length || actual.included?.files?.length || 0,
    },
  };
}

export function runEvaluationSuite({ suiteDir, out = ".cortex/eval/results.json" } = {}) {
  if (!suiteDir) throw new Error("suite directory is required");
  const root = resolve(suiteDir);
  if (!existsSync(root)) throw new Error(`suite directory not found: ${suiteDir}`);

  const tasks = suiteFiles(root).flatMap(file => {
    const value = readJson(file);
    return Array.isArray(value.tasks) ? value.tasks : [value];
  });
  const results = tasks.map(task => runTask(task, root));
  const passed = results.filter(result => result.pass).length;
  const failed = results.length - passed;
  const report = {
    version: "cortex-eval-v1",
    generatedAtUtc: new Date().toISOString(),
    suite: root,
    summary: {
      total: results.length,
      passed,
      failed,
      pass_rate: results.length ? Math.round((passed / results.length) * 100) / 100 : 1,
      evidence_count: results.reduce((sum, result) => sum + result.metrics.evidence_count, 0),
      unknown_count: results.reduce((sum, result) => sum + result.metrics.unknown_count, 0),
      runtime_ms: results.reduce((sum, result) => sum + result.duration_ms, 0),
    },
    results,
  };
  writeJson(out, report);
  return report;
}

export default {
  runEvaluationSuite,
};
