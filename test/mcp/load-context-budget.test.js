import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { getContextBudget, loadContext } from "../../src/mcp-server/load-context.js";

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

function makeRepo() {
  const root = mkdtempSync(join(tmpdir(), "cortex-load-context-"));
  const cortexDir = join(root, ".cortex");
  fs.mkdirSync(cortexDir, { recursive: true });
  fs.writeFileSync(join(cortexDir, "repo_architecture.md"), "# Architecture\n");
  fs.writeFileSync(join(cortexDir, "repo_relations.json"), "[]\n");
  fs.writeFileSync(join(cortexDir, "repo-compressed.xml"), "<compressed />\n");
  fs.writeFileSync(join(cortexDir, "repo-full.xml"), "<full />\n");

  writeJson(join(cortexDir, "manifest.json"), {
    artifacts: {
      architecture: { path: "repo_architecture.md", estimatedTokens: 10, sizeBytes: 15 },
      relations: { path: "repo_relations.json", estimatedTokens: 5, sizeBytes: 3 },
      repomixCompressed: { path: "repo-compressed.xml", estimatedTokens: 20000, sizeBytes: 100000 },
      repomixFull: { path: "repo-full.xml", estimatedTokens: 60000, sizeBytes: 250000 },
    },
    contextTiers: {
      "tier-4-review": {
        artifacts: ["architecture", "relations", "repomixCompressed"],
        estimatedTokens: 20015,
        sizeBytes: 100018,
      },
      "tier-5-full": {
        artifacts: ["architecture", "relations", "repomixCompressed", "repomixFull"],
        estimatedTokens: 80015,
        sizeBytes: 350018,
      },
    },
    commit: "unknown",
  });

  return root;
}

test("load_context returns budget metadata and enforces repo-full isolation", async () => {
  const repo = makeRepo();

  const review = await loadContext("tier-4-review", repo);
  assert.equal(review.budget.localInferenceProfile, "caution");
  assert.equal(review.budget.safeOnLocalLlm, true);
  assert.equal(review.selectedContextPlan.strategy, "static-tier");
  assert.ok(review.warnings.some(item => item.includes("compressed RepoMix")));
  assert.equal(review.artifacts.some(item => item.path.endsWith("repo-full.xml")), false);

  const full = await loadContext("tier-5-full", repo);
  assert.equal(full.budget.localInferenceProfile, "expensive");
  assert.equal(full.budget.safeOnLocalLlm, false);
  assert.equal(full.selectedContextPlan.strategy, "static-tier");
  assert.equal(full.artifacts.some(item => item.path.endsWith("repo-full.xml")), true);
});

test("get_context_budget returns downgrade guidance for full tier", async () => {
  const repo = makeRepo();
  const budget = await getContextBudget("tier-5-full", repo);

  assert.equal(budget.recommendedDowngradeTier, "tier-4-review");
  assert.match(budget.escalationGuidance, /Try tier-4-review first/);
});

test("load_context supports budget-aware slicing when task and budget are provided", async () => {
  const repo = makeRepo();
  const result = await loadContext("tier-5-full", repo, {
    task: "map relationships",
    modelProfile: "local-32k",
    budgetTokens: 100,
  });

  assert.equal(result.selectedContextPlan.strategy, "budgeted-repo-map");
  assert.equal(result.excludedArtifacts.some(item => item.key === "repomixFull"), true);
});
