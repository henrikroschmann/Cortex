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
  fs.writeFileSync(join(cortexDir, "repo_map.compact.md"), "# Repo Map\n");
  fs.writeFileSync(join(cortexDir, "repo_symbols_ranked.json"), "{\"symbols\":[]}\n");
  fs.writeFileSync(join(cortexDir, "repo_symbol_edges.json"), "{\"edges\":[]}\n");
  fs.writeFileSync(join(cortexDir, "repo_index.json"), "{\"files\":[]}\n");
  fs.writeFileSync(join(cortexDir, "repo_facts.json"), "{\"facts\":[]}\n");
  fs.writeFileSync(join(cortexDir, "repo_relations.json"), "[]\n");
  fs.mkdirSync(join(cortexDir, "graph"), { recursive: true });
  fs.writeFileSync(join(cortexDir, "graph", "facts.json"), "{\"facts\":[]}\n");
  fs.writeFileSync(join(cortexDir, "repo_signatures_all.json"), "{\"typescript\":{},\"csharp\":{}}\n");
  fs.writeFileSync(join(cortexDir, "repo-compressed.xml"), "<compressed />\n");
  fs.writeFileSync(join(cortexDir, "repo-full.xml"), "<full />\n");

  writeJson(join(cortexDir, "manifest.json"), {
    artifacts: {
      architecture: { path: "repo_architecture.md", estimatedTokens: 10, sizeBytes: 15 },
      repoMapCompact: { path: "repo_map.compact.md", estimatedTokens: 20, sizeBytes: 30, category: "repo-map", flags: ["budget-friendly"] },
      repoSymbolsRanked: { path: "repo_symbols_ranked.json", estimatedTokens: 20, sizeBytes: 30, category: "repo-map", flags: ["budget-friendly"] },
      repoSymbolEdges: { path: "repo_symbol_edges.json", estimatedTokens: 20, sizeBytes: 30, category: "repo-map", flags: ["structured"] },
      graphFacts: { path: "graph/facts.json", estimatedTokens: 20, sizeBytes: 30, category: "graph", flags: ["structured"] },
      semanticIndex: { path: "repo_index.json", estimatedTokens: 20, sizeBytes: 30, category: "semantic-index", flags: ["structured"] },
      facts: { path: "repo_facts.json", estimatedTokens: 20, sizeBytes: 30, category: "facts", flags: ["structured"] },
      relations: { path: "repo_relations.json", estimatedTokens: 5, sizeBytes: 3 },
      mergedAst: { path: "repo_signatures_all.json", estimatedTokens: 20, sizeBytes: 30, category: "signatures", flags: ["structured"] },
      repomixCompressed: { path: "repo-compressed.xml", estimatedTokens: 20000, sizeBytes: 100000 },
      repomixFull: { path: "repo-full.xml", estimatedTokens: 60000, sizeBytes: 250000 },
    },
    contextTiers: {
      "tier-4-review": {
        artifacts: ["architecture", "repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst", "semanticIndex", "facts", "repomixCompressed"],
        estimatedTokens: 20135,
        sizeBytes: 100228,
      },
      "tier-5-full": {
        artifacts: ["architecture", "repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst", "semanticIndex", "facts", "repomixCompressed", "repomixFull"],
        estimatedTokens: 80135,
        sizeBytes: 350228,
      },
    },
    commit: "unknown",
  });

  return root;
}

test("load_context defaults review and full tiers to repo-map-first loading on local-32k", async () => {
  const repo = makeRepo();

  const review = await loadContext("tier-4-review", repo);
  assert.equal(review.budget.localInferenceProfile, "caution");
  assert.equal(review.budget.safeOnLocalLlm, true);
  assert.equal(review.selectedContextPlan.strategy, "budgeted-repo-map");
  assert.equal(review.selectedContextPlan.strategyReason, "active-flow-default");
  assert.ok(review.warnings.some(item => item.includes("compressed RepoMix")));
  assert.equal(review.artifacts.some(item => item.path.endsWith("repo-full.xml")), false);
  assert.equal(review.artifacts.some(item => item.key === "repomixCompressed"), false);
  assert.equal(review.selectedContextPlan.escalation.available, true);
  assert.equal(review.selectedContextPlan.escalation.requiresRepomix, true);
  assert.equal(review.selectedContextPlan.repomixDecision.status, "not_required");

  const full = await loadContext("tier-5-full", repo);
  assert.equal(full.budget.localInferenceProfile, "expensive");
  assert.equal(full.budget.safeOnLocalLlm, false);
  assert.equal(full.selectedContextPlan.strategy, "budgeted-repo-map");
  assert.equal(full.selectedContextPlan.strategyReason, "active-flow-default");
  assert.equal(full.artifacts.some(item => item.path.endsWith("repo-full.xml")), false);
  assert.equal(full.selectedContextPlan.escalation.available, true);
  assert.equal(full.selectedContextPlan.escalation.requiresRepomix, true);
  assert.equal(full.selectedContextPlan.repomixDecision.status, "not_required");
});

test("get_context_budget returns downgrade guidance for full tier", async () => {
  const repo = makeRepo();
  const budget = await getContextBudget("tier-5-full", repo);

  assert.equal(budget.recommendedDowngradeTier, "tier-4-review");
  assert.match(budget.escalationGuidance, /Try tier-4-review first/);
  assert.equal(budget.selectedContextPlan.escalation.available, true);
  assert.equal(budget.selectedContextPlan.escalation.targetTier, "tier-5-full");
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
  assert.equal(result.selectedContextPlan.repomixDecision.status, "not_required");
});

test("explicit static full-tier loading remains available as a compatibility path", async () => {
  const repo = makeRepo();
  const result = await loadContext("tier-5-full", repo, {
    modelProfile: "local-32k",
    preserveStaticLoad: true,
  });

  assert.equal(result.selectedContextPlan.strategy, "static-tier");
  assert.equal(result.selectedContextPlan.strategyReason, "compatibility-static");
  assert.equal(result.artifacts.some(item => item.path.endsWith("repo-full.xml")), true);
  assert.equal(result.selectedContextPlan.repomixDecision.status, "required");
  assert.ok(result.warnings.some(item => item.includes("Full tier")));
});
