import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { runEvaluationSuite } from "../../src/core/eval-harness.js";

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, "utf8"));
}

test("implementation-planning workflow suite runs end to end with RepoMix skipped", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "cortex-eval-proof-"));
  const out = join(outDir, "results.json");
  const suite = join("test", "fixtures", "eval-proof-ts", "suite");

  const result = await runEvaluationSuite({ suiteDir: suite, out });
  const workflowResult = result.results.find(item => item.type === "implementation-planning-workflow");
  const reviewResult = result.results.find(item => item.type === "review-context-proof");

  assert.equal(result.summary.total, 2);
  assert.equal(result.summary.failed, 0);
  assert.equal(result.scorecard.primaryWorkflowPass, true);
  assert.equal(result.scorecard.reviewContextProofPass, true);
  assert.equal(workflowResult.pass, true);
  assert.ok(workflowResult.metrics.selected_skill_id);
  assert.ok(workflowResult.metrics.selected_skill_support_tier);
  assert.equal(workflowResult.metrics.selected_context_strategy, "budgeted-repo-map");
  assert.equal(workflowResult.metrics.repomix_required, false);
  assert.equal(workflowResult.metrics.verification_status, "pass");
  assert.equal(workflowResult.metrics.outcome_status, "pass");
  assert.equal(workflowResult.workflow.repomix_skipped, true);
  assert.equal(reviewResult.pass, true);
  assert.ok(reviewResult.metrics.selected_skill_id);
  assert.equal(reviewResult.metrics.selected_context_strategy, "budgeted-repo-map");
  assert.equal(reviewResult.metrics.repomix_required, false);
  assert.equal(reviewResult.metrics.context_load_success, true);
  assert.equal(reviewResult.metrics.graph_first_artifacts_selected, true);
  assert.equal(reviewResult.metrics.outcome_status, "pass");
  assert.equal(fs.existsSync(join(dirname(out), "scorecard.md")), true);
  assert.equal(fs.existsSync(workflowResult.workflow.review_evidence_path), true);

  const reviewEvidence = readJson(workflowResult.workflow.review_evidence_path);
  assert.ok(Array.isArray(reviewEvidence.fileScope));
  assert.ok(reviewEvidence.selectedTier);
  assert.ok(reviewEvidence.budget);
  assert.ok(reviewEvidence.verification);
  assert.ok(reviewEvidence.riskSummary);

  const repomixPlaceholder = fs.readFileSync(
    join(workflowResult.workflow.analyzed_repo, ".cortex", "repo-full.xml"),
    "utf8",
  );
  assert.match(repomixPlaceholder, /cortex-repomix-skipped/);
});

test("implementation-planning workflow reports blocking gaps for missing targets", async () => {
  const suiteRoot = mkdtempSync(join(tmpdir(), "cortex-eval-proof-negative-"));
  const out = join(suiteRoot, "results.json");
  const repo = resolve("test", "fixtures", "eval-proof-ts", "repo");
  const capability = resolve("test", "fixtures", "eval-proof-ts", "capabilities", "planner-eval.json");

  fs.writeFileSync(join(suiteRoot, "workflow.json"), JSON.stringify({
    id: "missing-target-workflow",
    type: "implementation-planning-workflow",
    repo,
    task: "implement architecture-aware planning safeguards for reviewer evidence",
    target: "typescript:src/domain/planner-service.ts:missingPlanArchitectureChange",
    capability,
  }, null, 2));

  const result = await runEvaluationSuite({ suiteDir: suiteRoot, out });
  const workflowResult = result.results[0];

  assert.equal(result.summary.failed, 1);
  assert.equal(result.scorecard.primaryWorkflowPass, false);
  assert.equal(workflowResult.pass, false);
  assert.ok(workflowResult.knownBlockingGaps.some(item => item.includes("Target symbol was not found")));
  assert.ok(result.scorecard.knownBlockingGaps.some(item => item.includes("Target symbol was not found")));
});

test("supported-skill suite reports the reviewed core skills and outcome metadata", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "cortex-eval-supported-skills-"));
  const out = join(outDir, "results.json");
  const suite = join("test", "fixtures", "eval-supported-skills", "suite");

  const result = await runEvaluationSuite({ suiteDir: suite, out }, {now:"2026-05-09T00:00:00Z"});

  assert.equal(result.summary.total, 5);
  assert.equal(result.summary.failed, 0);
  assert.equal(result.scorecard.supportedSkillPass, true);
  assert.equal(result.scorecard.supportedSkillSummaries.length, 5);
  assert.equal(result.scorecard.supportedSkillSummaries.every(item => item.stale === false), true);

  for (const item of result.results) {
    assert.equal(item.type, "supported-skill-routing");
    assert.equal(item.metrics.selected_skill_support_tier, "supported-core");
    assert.equal(item.metrics.selected_skill_stale, false);
    assert.equal(item.metrics.outcome_status, "pass");
  }
});
