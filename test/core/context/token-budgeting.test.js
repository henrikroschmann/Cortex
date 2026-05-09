import test from "node:test";
import assert from "node:assert/strict";
import { buildTierBudget } from "../../../src/core/context/budget-profile.js";
import { selectContextPlan } from "../../../src/core/context/context-selection.js";
import { buildRepoMap } from "../../../src/core/context/repo-map.js";
import { getContextWindowProfile, resolveBudgetWindow } from "../../../src/core/context/runtime-profiles.js";

function makeManifest() {
  return {
    tokenEstimator: { id: "heuristic-byte-ratio", version: "v1" },
    artifacts: {
      manifest: { path: "manifest.json", estimatedTokens: 50, sizeBytes: 100, category: "metadata", flags: ["core"] },
      architecture: { path: "repo_architecture.md", estimatedTokens: 200, sizeBytes: 800, category: "documentation", flags: ["summary"] },
      entrypoints: { path: "repo_entrypoints.json", estimatedTokens: 150, sizeBytes: 600, category: "entrypoints", flags: ["structured"] },
      repoMapCompact: { path: "repo_map.compact.md", estimatedTokens: 400, sizeBytes: 1600, category: "repo-map", flags: ["budget-friendly"] },
      repoSymbolsRanked: { path: "repo_symbols_ranked.json", estimatedTokens: 500, sizeBytes: 2000, category: "repo-map", flags: ["budget-friendly"] },
      semanticIndex: { path: "repo_index.json", estimatedTokens: 900, sizeBytes: 3600, category: "semantic-index", flags: ["structured"] },
      relations: { path: "repo_relations.json", estimatedTokens: 1_500, sizeBytes: 6000, category: "relations", flags: ["structured"] },
      mergedAst: { path: "repo_signatures_all.json", estimatedTokens: 22_000, sizeBytes: 88_000, category: "signatures", flags: ["structured"] },
      facts: { path: "repo_facts.json", estimatedTokens: 1_200, sizeBytes: 4800, category: "facts", flags: ["structured"] },
      repomixCompressed: { path: "repo-compressed.xml", estimatedTokens: 18_000, sizeBytes: 72_000, category: "repomix", flags: ["compressed-pack"] },
      repomixFull: { path: "repo-full.xml", estimatedTokens: 80_000, sizeBytes: 320_000, category: "repomix", flags: ["full-pack", "expensive"] },
    },
    contextTiers: {
      "tier-3-implement": {
        artifacts: ["manifest", "architecture", "entrypoints", "repoMapCompact", "repoSymbolsRanked", "semanticIndex", "relations", "mergedAst", "facts"],
        estimatedTokens: 26_900,
        sizeBytes: 0,
      },
      "tier-5-full": {
        artifacts: ["manifest", "architecture", "entrypoints", "repoMapCompact", "repoSymbolsRanked", "semanticIndex", "relations", "mergedAst", "facts", "repomixCompressed", "repomixFull"],
        estimatedTokens: 124_900,
        sizeBytes: 0,
      },
    },
  };
}

test("runtime profiles expose usable input budgets", () => {
  const local = getContextWindowProfile("local-32k");
  assert.equal(local.usableInputTokens, 26_624);

  const resolved = resolveBudgetWindow({ modelProfile: "cloud-200k", budgetTokens: 500_000 });
  assert.equal(resolved.effectiveBudgetTokens, resolved.usableInputTokens);
  assert.ok(resolved.warnings.some(item => item.includes("capped")));
});

test("tier budget reports fit and overflow against model profile budgets", () => {
  const manifest = makeManifest();
  const budget = buildTierBudget(manifest, "tier-5-full", { modelProfile: "local-32k" });

  assert.equal(budget.modelProfile, "local-32k");
  assert.equal(budget.fitsBudget, false);
  assert.ok(budget.overflowTokens > 0);
  assert.equal(budget.recommendedContextStrategy, "budgeted-repo-map");
});

test("context selection falls back to repo-map-first slicing when tier exceeds budget", () => {
  const manifest = makeManifest();
  const plan = selectContextPlan(manifest, {
    requestedTier: "tier-5-full",
    task: "map service relationships",
    modelProfile: "local-32k",
    budgetTokens: 10_000,
  });

  assert.equal(plan.strategy, "budgeted-repo-map");
  assert.equal(plan.requestedFitsBudget, false);
  assert.ok(plan.selectedArtifacts.some(item => item.key === "repoMapCompact"));
  assert.equal(plan.excludedArtifacts.some(item => item.key === "repomixFull"), true);
});

test("repo map ranks entrypoint-connected files above leaf files", () => {
  const repoMap = buildRepoMap({
    repoPath: ".",
    signatures: {
      typescript: {
        "src/index.ts": {
          functions: [{ name: "bootstrap" }],
          classes: [],
          components: [],
          hooks: [],
        },
        "src/service.ts": {
          functions: [{ name: "runService" }],
          classes: [{ name: "ServiceRunner" }],
          components: [],
          hooks: [],
        },
      },
      csharp: {},
    },
    facts: {
      byFile: {
        "src/index.ts": [{ kind: "entrypoint" }],
        "src/service.ts": [{ kind: "service" }],
      },
    },
    relations: {
      relations: [{ from: "src/index.ts", to: "src/service.ts", type: "imports-internal", confidence: 0.9 }],
    },
    entrypoints: {
      entrypoints: [{ file: "src/index.ts", kind: "entrypoint" }],
    },
    semanticIndex: {
      "src/index.ts": ["entrypoint"],
      "src/service.ts": ["application service"],
    },
  });

  assert.equal(repoMap.repoMap.files[0].path, "src/index.ts");
  assert.ok(repoMap.repoSymbolsRanked.symbols.length >= 2);
});
