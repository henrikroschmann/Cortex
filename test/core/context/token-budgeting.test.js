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
      repoMap: { path: "repo_map.json", estimatedTokens: 700, sizeBytes: 2800, category: "repo-map", flags: ["budget-friendly", "structured"] },
      repoSymbolsRanked: { path: "repo_symbols_ranked.json", estimatedTokens: 500, sizeBytes: 2000, category: "repo-map", flags: ["budget-friendly"] },
      repoSymbolEdges: { path: "repo_symbol_edges.json", estimatedTokens: 300, sizeBytes: 1200, category: "repo-map", flags: ["structured"] },
      graphFacts: { path: "graph/facts.json", estimatedTokens: 600, sizeBytes: 2400, category: "graph", flags: ["structured"] },
      semanticIndex: { path: "repo_index.json", estimatedTokens: 900, sizeBytes: 3600, category: "semantic-index", flags: ["structured"] },
      relations: { path: "repo_relations.json", estimatedTokens: 1_500, sizeBytes: 6000, category: "relations", flags: ["structured"] },
      mergedAst: { path: "repo_signatures_all.json", estimatedTokens: 22_000, sizeBytes: 88_000, category: "signatures", flags: ["structured"] },
      facts: { path: "repo_facts.json", estimatedTokens: 1_200, sizeBytes: 4800, category: "facts", flags: ["structured"] },
      repomixCompressed: { path: "repo-compressed.xml", estimatedTokens: 18_000, sizeBytes: 72_000, category: "repomix", flags: ["compressed-pack"] },
      repomixFull: { path: "repo-full.xml", estimatedTokens: 80_000, sizeBytes: 320_000, category: "repomix", flags: ["full-pack", "expensive"] },
    },
    contextTiers: {
      "tier-1-orient": {
        artifacts: ["manifest", "architecture", "entrypoints"],
        estimatedTokens: 400,
        sizeBytes: 0,
      },
      "tier-2-navigate": {
        artifacts: ["manifest", "architecture", "entrypoints", "repoMapCompact", "repoMap", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "facts", "relations", "semanticIndex"],
        estimatedTokens: 6_500,
        sizeBytes: 0,
      },
      "tier-3-implement": {
        artifacts: ["manifest", "architecture", "entrypoints", "repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst", "semanticIndex", "facts"],
        estimatedTokens: 27_800,
        sizeBytes: 0,
      },
      "tier-4-review": {
        artifacts: ["manifest", "architecture", "entrypoints", "repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst", "semanticIndex", "facts", "repomixCompressed"],
        estimatedTokens: 45_800,
        sizeBytes: 0,
      },
      "tier-5-full": {
        artifacts: ["manifest", "architecture", "entrypoints", "repoMapCompact", "repoSymbolsRanked", "repoSymbolEdges", "graphFacts", "relations", "mergedAst", "semanticIndex", "facts", "repomixCompressed", "repomixFull"],
        estimatedTokens: 125_800,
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
  assert.equal(budget.defaultLoadStrategy, "budgeted-repo-map");
  assert.equal(budget.defaultLoadReason, "active-flow-default");
});

test("context selection defaults to graph-first slicing for active implementation tiers", () => {
  const manifest = makeManifest();
  manifest.contextTiers["tier-3-implement"].estimatedTokens = 26_000;
  manifest.artifacts.mergedAst.estimatedTokens = 21_000;
  const plan = selectContextPlan(manifest, {
    requestedTier: "tier-3-implement",
    task: "implement planning workflow",
    modelProfile: "local-32k",
    budgetTokens: 40_000,
  });

  assert.equal(plan.strategy, "budgeted-repo-map");
  assert.equal(plan.strategyReason, "active-flow-default");
  assert.equal(plan.requestedFitsBudget, true);
  assert.equal(plan.escalation.available, true);
  assert.equal(plan.escalation.targetTier, "tier-3-implement");
  assert.equal(plan.escalation.requiresRepomix, false);
  assert.equal(plan.repomixDecision.status, "not_required");
});

test("active review and full tiers keep RepoMix as escalation even when budget is tight", () => {
  const manifest = makeManifest();
  const plan = selectContextPlan(manifest, {
    requestedTier: "tier-5-full",
    task: "map service relationships",
    modelProfile: "local-32k",
    budgetTokens: 10_000,
  });

  assert.equal(plan.strategy, "budgeted-repo-map");
  assert.equal(plan.strategyReason, "active-flow-default");
  assert.equal(plan.requestedFitsBudget, false);
  assert.ok(plan.selectedArtifacts.some(item => item.key === "repoMapCompact"));
  assert.equal(plan.excludedArtifacts.some(item => item.key === "repomixFull"), true);
  assert.equal(plan.escalation.available, true);
  assert.equal(plan.escalation.requiresRepomix, true);
  assert.equal(plan.repomixDecision.status, "not_required");
});

test("orient and navigate tiers remain static by default on local-32k", () => {
  const manifest = makeManifest();

  const orient = selectContextPlan(manifest, {
    requestedTier: "tier-1-orient",
    modelProfile: "local-32k",
  });
  assert.equal(orient.strategy, "static-tier");
  assert.equal(orient.strategyReason, "fits-budget-static");

  const navigate = selectContextPlan(manifest, {
    requestedTier: "tier-2-navigate",
    modelProfile: "local-32k",
  });
  assert.equal(navigate.strategy, "static-tier");
  assert.equal(navigate.strategyReason, "fits-budget-static");
});

test("hosted profiles also default active tiers to graph-first slicing", () => {
  const manifest = makeManifest();
  const plan = selectContextPlan(manifest, {
    requestedTier: "tier-3-implement",
    modelProfile: "cloud-200k",
  });

  assert.equal(plan.strategy, "budgeted-repo-map");
  assert.equal(plan.strategyReason, "active-flow-default");
  assert.equal(plan.repomixDecision.status, "not_required");
});

test("preserveStaticLoad keeps static-tier behavior as a compatibility escape hatch", () => {
  const manifest = makeManifest();
  const plan = selectContextPlan(manifest, {
    requestedTier: "tier-5-full",
    modelProfile: "local-32k",
    preserveStaticLoad: true,
  });

  assert.equal(plan.strategy, "static-tier");
  assert.equal(plan.strategyReason, "compatibility-static");
  assert.equal(plan.escalation.available, false);
  assert.equal(plan.repomixDecision.status, "required");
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
