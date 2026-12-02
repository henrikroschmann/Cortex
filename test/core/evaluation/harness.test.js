import test from "node:test";
import assert from "node:assert/strict";
import { buildEvaluationScorecard, renderEvaluationScorecardMarkdown } from "../../../src/core/evaluation/harness.js";

function passingSubscores() {
  return {
    planning_quality: { pass: true, reasons: [] },
    evidence_completeness: { pass: true, reasons: [] },
    verification_success: { pass: true, reasons: [] },
    review_evidence_usefulness: { pass: true, reasons: [] },
  };
}

test("evaluation scorecard aggregates workflow metrics and renders markdown", () => {
  const results = [
    {
      id: "architecture-aware-implementation-planning-ts",
      type: "implementation-planning-workflow",
      pass: true,
      metrics: {
        selected_context_strategy: "budgeted-repo-map",
        requested_tier: "tier-3-implement",
        selected_tier: "tier-3-implement",
        repomix_required: false,
        verification_status: "pass",
      },
      subscores: passingSubscores(),
      knownBlockingGaps: [],
    },
    {
      id: "review-context-proof-ts",
      type: "review-context-proof",
      pass: true,
      metrics: {
        selected_skill_id: "architecture-review",
        selected_skill_support_tier: "supported-core",
        selected_skill_stale: false,
        selected_context_strategy: "budgeted-repo-map",
        requested_tier: "tier-4-review",
        selected_tier: "tier-4-review",
        repomix_required: false,
        context_load_success: true,
        graph_first_artifacts_selected: true,
        outcome_status: "pass",
      },
      subscores: {},
      knownBlockingGaps: [],
    },
    {
      id: "supported-architecture-review",
      type: "supported-skill-routing",
      pass: true,
      metrics: {
        selected_skill_id: "architecture-review",
        selected_skill_support_tier: "supported-core",
        selected_skill_stale: false,
        selected_context_strategy: "static-tier",
        requested_tier: "tier-1-orient",
        selected_tier: "tier-1-orient",
        repomix_required: false,
        verification_status: null,
        outcome_status: "pass",
      },
      subscores: {},
      knownBlockingGaps: [],
    },
    {
      id: "supported-service-relationship-mapping",
      type: "supported-skill-routing",
      pass: true,
      metrics: {
        selected_skill_id: "service-relationship-mapping",
        selected_skill_support_tier: "supported-core",
        selected_skill_stale: false,
        selected_context_strategy: "static-tier",
        requested_tier: "tier-2-navigate",
        selected_tier: "tier-2-navigate",
        repomix_required: false,
        verification_status: null,
        outcome_status: "pass",
      },
      subscores: {},
      knownBlockingGaps: [],
    },
    {
      id: "supported-feature-development-guide",
      type: "supported-skill-routing",
      pass: true,
      metrics: {
        selected_skill_id: "feature-development-guide",
        selected_skill_support_tier: "supported-core",
        selected_skill_stale: false,
        selected_context_strategy: "budgeted-repo-map",
        requested_tier: "tier-3-implement",
        selected_tier: "tier-3-implement",
        repomix_required: false,
        verification_status: null,
        outcome_status: "pass",
      },
      subscores: {},
      knownBlockingGaps: [],
    },
    {
      id: "supported-test-gap-from-impact-trace",
      type: "supported-skill-routing",
      pass: true,
      metrics: {
        selected_skill_id: "test-gap-from-impact-trace",
        selected_skill_support_tier: "supported-core",
        selected_skill_stale: false,
        selected_context_strategy: "static-tier",
        requested_tier: "tier-2-navigate",
        selected_tier: "tier-2-navigate",
        repomix_required: false,
        verification_status: null,
        outcome_status: "pass",
      },
      subscores: {},
      knownBlockingGaps: [],
    },
    {
      id: "supported-refactoring-safety",
      type: "supported-skill-routing",
      pass: true,
      metrics: {
        selected_skill_id: "refactoring-safety",
        selected_skill_support_tier: "supported-core",
        selected_skill_stale: false,
        selected_context_strategy: "budgeted-repo-map",
        requested_tier: "tier-3-implement",
        selected_tier: "tier-3-implement",
        repomix_required: false,
        verification_status: null,
        outcome_status: "pass",
      },
      subscores: {},
      knownBlockingGaps: [],
    },
  ];

  const scorecard = buildEvaluationScorecard(results, "C:/tmp/results.json", {now:"2026-05-09T00:00:00Z"});
  assert.equal(scorecard.primaryWorkflowPass, true);
  assert.equal(scorecard.workflowTaskCount, 1);
  assert.equal(scorecard.reviewContextProofPass, true);
  assert.equal(scorecard.supportedSkillPass, true);
  assert.equal(scorecard.subscores.planning_quality.pass, true);
  assert.equal(scorecard.repomixRequired, false);
  assert.equal(scorecard.supportedSkillSummaries.length, 5);
  assert.equal(scorecard.supportedSkillSummaries.every(item => item.stale === false), true);

  const markdown = renderEvaluationScorecardMarkdown(scorecard);
  assert.match(markdown, /Selected context strategy: budgeted-repo-map/);
  assert.match(markdown, /RepoMix required: no/);
  assert.match(markdown, /verification_success: 1\/1 \(pass\)/);
  assert.match(markdown, /Graph-first artifacts selected: yes/);
  assert.match(markdown, /Supported-skill gate: yes/);
  assert.match(markdown, /Support tier: supported-core/);
});
