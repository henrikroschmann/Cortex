import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { findBestSkill, listSkillDirs } from "../../../src/core/skill-matcher.js";
import { isManifestFresh } from "../../../src/core/repo-state.js";
import { buildTaskEnvelope, getSkillWithContext, listSkills } from "../../../src/core/task-orchestrator.js";

function slugForPlaybook(file) {
  return basename(file, ".md")
    .replace(/^cortex-/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

function makeAnalyzedRepo() {
  const root = mkdtempSync(join(tmpdir(), "cortex-skills-route-"));
  fs.mkdirSync(join(root, ".cortex"), { recursive: true });
  fs.writeFileSync(join(root, ".cortex", "repo_architecture.md"), "# Architecture\n");
  fs.writeFileSync(join(root, ".cortex", "repo_relations.json"), "[]\n");

  writeJson(join(root, ".cortex", "manifest.json"), {
    artifacts: {
      architecture: {
        path: "repo_architecture.md",
        estimatedTokens: 10,
        sizeBytes: 15,
      },
      relations: {
        path: "repo_relations.json",
        estimatedTokens: 5,
        sizeBytes: 3,
      },
    },
    contextTiers: {
      "tier-1-orient": {
        description: "orient",
        estimatedTokens: 10,
        sizeBytes: 15,
        artifacts: ["architecture"],
        budget: {
          tier: "tier-1-orient",
          estimatedTokens: 10,
          sizeBytes: 15,
          localInferenceProfile: "safe",
          safeOnLocalLlm: true,
          recommendedDowngradeTier: null,
          escalationGuidance: "Use for architecture overviews and orientation. No downgrade needed.",
          warnings: [],
        },
      },
      "tier-2-navigate": {
        description: "navigate",
        estimatedTokens: 15,
        sizeBytes: 18,
        artifacts: ["architecture", "relations"],
        budget: {
          tier: "tier-2-navigate",
          estimatedTokens: 15,
          sizeBytes: 18,
          localInferenceProfile: "safe",
          safeOnLocalLlm: true,
          recommendedDowngradeTier: "tier-1-orient",
          escalationGuidance: "Prefer this tier for symbol lookup and relationship tracing before escalating to implementation or review bundles.",
          warnings: [],
        },
      },
      "tier-3-implement": {
        description: "implement",
        estimatedTokens: 15,
        sizeBytes: 18,
        artifacts: ["architecture", "relations"],
        budget: {
          tier: "tier-3-implement",
          estimatedTokens: 15,
          sizeBytes: 18,
          localInferenceProfile: "safe",
          safeOnLocalLlm: true,
          recommendedDowngradeTier: "tier-2-navigate",
          escalationGuidance: "This is the default implementation tier for local-LLM workflows. Escalate only when review evidence requires RepoMix artifacts.",
          warnings: [],
        },
      },
      "tier-4-review": {
        description: "review",
        estimatedTokens: 15,
        sizeBytes: 18,
        artifacts: ["architecture", "relations"],
        budget: {
          tier: "tier-4-review",
          estimatedTokens: 15,
          sizeBytes: 18,
          localInferenceProfile: "caution",
          safeOnLocalLlm: true,
          recommendedDowngradeTier: "tier-3-implement",
          escalationGuidance: "Review tier includes compressed RepoMix. Prefer plan/review tasks and sequential tool loops on constrained local inference.",
          warnings: [],
        },
      },
      "tier-5-full": {
        description: "full",
        estimatedTokens: 15,
        sizeBytes: 18,
        artifacts: ["architecture", "relations"],
        budget: {
          tier: "tier-5-full",
          estimatedTokens: 15,
          sizeBytes: 18,
          localInferenceProfile: "expensive",
          safeOnLocalLlm: false,
          recommendedDowngradeTier: "tier-4-review",
          escalationGuidance: "Full tier should be used only for explicit cross-cutting or full-source investigations. Try tier-4-review first on a local LLM workflow.",
          warnings: [],
        },
      },
    },
    commit: "unknown",
  });

  return root;
}

test("all playbooks have generated Cortex skills", () => {
  const playbooks = fs.readdirSync("docs/playbooks")
    .filter(file => /^cortex-.*\.md$/.test(file))
    .map(slugForPlaybook)
    .sort();
  const skillDirs = listSkillDirs();

  assert.equal(playbooks.length, 36);
  for (const skillId of playbooks) {
    assert.ok(skillDirs.includes(skillId), `${skillId} should be available as a skill`);
    assert.equal(fs.existsSync(join("src", "skills", skillId, "SKILL.md")), true);
  }
});

test("skill matcher routes representative prompts to converted playbook skills", () => {
  assert.equal(findBestSkill("investigate a silent notification bug")?.id, "bug-investigation");
  assert.equal(findBestSkill("map service relationships")?.id, "service-relationship-mapping");
});

test("skills CLI lists, routes, and returns skill context", { skip: !fs.existsSync("node_modules/commander") }, async () => {
  const repo = makeAnalyzedRepo();

  const reviewClock = { now: "2026-05-09T00:00:00Z" };
  const listed = { skills: listSkills(reviewClock) };
  assert.ok(listed.skills.some(skill => skill.id === "bug-investigation"));
  const supportedSkill = listed.skills.find(skill => skill.id === "service-relationship-mapping");
  assert.ok(supportedSkill);
  assert.equal(supportedSkill.support.tier, "supported-core");
  assert.equal(supportedSkill.support.workflowRole, "service-relationship-mapping");
  assert.equal(supportedSkill.support.isStale, false);

  const route = await buildTaskEnvelope({ task: "map service relationships", repoPath: repo, mode: "plan" }, reviewClock);
  assert.equal(route.mode, "plan");
  assert.equal(route.suggestedSkill.id, "service-relationship-mapping");
  assert.equal(route.suggestedSkill.support.tier, "supported-core");
  assert.ok(Number.isFinite(route.suggestedSkill.matchScore));
  assert.ok(route.tier);
  assert.ok(Array.isArray(route.artifacts));
  assert.equal(route.recommendedNextTool, "get_skill_with_context");
  assert.equal(route.budget.localInferenceProfile, "safe");
  assert.equal(route.sizeBytes, 18);
  assert.equal(route.selectedContextPlan.strategy, "static-tier");
  assert.equal(route.routingMetadata.selectedSkillId, "service-relationship-mapping");
  assert.equal(route.routingMetadata.selectedSkillSupportTier, "supported-core");
  assert.equal(route.routingMetadata.selectedSkillStale, false);
  assert.equal(route.routingMetadata.selectedContextStrategy, "static-tier");

  const skillContext = await getSkillWithContext({
    skillName: "bug-investigation",
    task: "investigate a silent notification bug",
    repoPath: repo,
    mode: "fix",
  });
  assert.equal(skillContext.skill.id, "bug-investigation");
  assert.match(skillContext.skill.content, /## Cortex Tool Workflow/);
  assert.equal(skillContext.taskEnvelope.suggestedSkill.id, "bug-investigation");
  assert.ok(Array.isArray(skillContext.selectedArtifacts));
  assert.equal(skillContext.contextBudget.localInferenceProfile, "safe");
  assert.equal(skillContext.routingMetadata.selectedSkillId, "bug-investigation");
  assert.equal(skillContext.skill.support.tier, "experimental");
});

test("implementation routing defaults to budgeted repo-map on local-32k tiers", async () => {
  const repo = makeAnalyzedRepo();
  const route = await buildTaskEnvelope({
    task: "implement reminder workflow",
    repoPath: repo,
    mode: "plan",
  });

  assert.equal(route.requestedTier, "tier-3-implement");
  assert.equal(route.selectedContextPlan.strategy, "budgeted-repo-map");
  assert.equal(route.selectedContextPlan.strategyReason, "active-flow-default");
  assert.equal(route.budget.defaultLoadStrategy, "budgeted-repo-map");
  assert.equal(route.budget.defaultLoadReason, "active-flow-default");
  assert.equal(route.selectedContextPlan.escalation.available, true);
  assert.equal(route.selectedContextPlan.repomixDecision.status, "not_required");
});

test("skills parse tokenPolicy and propagate terse execution guidance", async () => {
  const repo = makeAnalyzedRepo();
  const skillsDir = mkdtempSync(join(tmpdir(), "cortex-custom-skills-"));
  fs.mkdirSync(join(skillsDir, "token-aware"), { recursive: true });
  fs.writeFileSync(join(skillsDir, "token-aware", "SKILL.md"), `---
name: Token Aware
description: Focus on concise review output.
tokenPolicy:
  defaultBudgetTokens: 9000
  maxBudgetTokens: 12000
  allowFullTier: false
  outputMode: terse
  requiredEvidence:
    - symbols
    - entrypoints
---

# Token Aware

## When to Use
- token aware
`);

  const route = await buildTaskEnvelope({
    task: "token aware review",
    repoPath: repo,
    mode: "plan",
  }, { skillsDir });
  assert.equal(route.tokenPolicy.defaultBudgetTokens, 9000);
  assert.equal(route.tokenPolicy.allowFullTier, false);

  const skillContext = await getSkillWithContext({
    skillName: "token-aware",
    task: "token aware review",
    repoPath: repo,
    mode: "plan",
  }, { skillsDir });

  assert.equal(skillContext.tokenPolicy.outputMode, "terse");
  assert.ok(skillContext.modeInstructions.constraints.some(item => item.includes("compact, delta-oriented")));
});

test("skills derive stale support metadata from last-reviewed age", async () => {
  const repo = makeAnalyzedRepo();
  const skillsDir = mkdtempSync(join(tmpdir(), "cortex-stale-skills-"));
  fs.mkdirSync(join(skillsDir, "stale-skill"), { recursive: true });
  fs.writeFileSync(join(skillsDir, "stale-skill", "SKILL.md"), `---
name: Stale Skill
description: Demonstrates stale support metadata.
support:
  tier: supported-core
  workflowRole: stale-demo
  owner: cortex-maintainers
  lastReviewed: 2025-01-01
  staleAfterDays: 30
  evalSuiteIds:
    - supported-stale-skill
---

# Stale Skill

## When to Use
- stale skill
`);

  const listed = listSkills({ skillsDir, now: "2026-05-08T00:00:00Z" });
  assert.equal(listed[0].support.isStale, true);
  assert.ok(listed[0].support.staleReasons.some(reason => reason.includes("older than 30 days")));

  const route = await buildTaskEnvelope({
    task: "stale skill",
    repoPath: repo,
    mode: "plan",
  }, { skillsDir, now: "2026-05-08T00:00:00Z" });
  assert.equal(route.routingMetadata.selectedSkillStale, true);
});

test("skills route auto-analyzes stale repositories without requiring repomix", { skip: !fs.existsSync("node_modules/commander") }, async () => {
  const repo = mkdtempSync(join(tmpdir(), "cortex-skills-route-stale-"));
  fs.mkdirSync(join(repo, "src"), { recursive: true });
  fs.writeFileSync(join(repo, "src", "service.js"), "export function handle() { return 1; }\n");

  const route = await buildTaskEnvelope({ task: "identify dead code", repoPath: repo, mode: "plan" });
  assert.equal(route.analyzed, true);
  assert.equal(fs.existsSync(join(repo, ".cortex", "repo-full.xml")), true);
  assert.equal(fs.readFileSync(join(repo, ".cortex", "repo-full.xml"), "utf8").includes("cortex-repomix-skipped"), true);
});

test("manifest with unknown commit is stale when repository commit is known", () => {
  const repo = mkdtempSync(join(tmpdir(), "cortex-manifest-freshness-"));
  const manifestPath = join(repo, ".cortex", "manifest.json");
  writeJson(manifestPath, { commit: "unknown" });

  assert.equal(isManifestFresh(manifestPath, repo, { getCurrentCommit: () => "abc123" }), false);

  writeJson(manifestPath, { commit: "abc123" });
  assert.equal(isManifestFresh(manifestPath, repo, { getCurrentCommit: () => "abc123" }), true);
});
