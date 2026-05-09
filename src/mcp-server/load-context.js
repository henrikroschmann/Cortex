import fs from "fs-extra";
import path from "path";
import { buildTierBudget } from "../core/context/budget-profile.js";
import { selectContextPlan } from "../core/context/context-selection.js";
import { logContextLoad } from "../core/context/history-telemetry.js";

// Cap any single artifact at 500,000 chars to stay within context windows
const MAX_CONTENT_CHARS = 500_000;

export async function loadContext(tier, repoPath = ".", options = {}) {
  const resolvedRepo = path.resolve(repoPath);
  const cortexDir = path.join(resolvedRepo, ".cortex");
  const manifestPath = path.join(cortexDir, "manifest.json");

  if (!(await fs.pathExists(manifestPath))) {
    throw new Error(
      `No .cortex/manifest.json found at ${cortexDir}. ` +
      "Run route_task or analyze_repo first."
    );
  }

  const manifest = await fs.readJson(manifestPath);
  const tierData = manifest.contextTiers?.[tier];

  if (!tierData) {
    const available = Object.keys(manifest.contextTiers || {}).join(", ");
    throw new Error(`Unknown tier "${tier}". Available: ${available}`);
  }

  const results = [];
  const warnings = [];
  const budget = buildTierBudget(manifest, tier, {
    modelProfile: options.modelProfile,
    budgetTokens: options.budgetTokens,
    tokenPolicy: options.tokenPolicy,
  });
  const useBudgetAwarePlan = Boolean(options.task || options.modelProfile || Number.isFinite(options.budgetTokens));
  const selectedContextPlan = selectContextPlan(manifest, {
    requestedTier: tier,
    task: options.task,
    modelProfile: options.modelProfile,
    budgetTokens: options.budgetTokens,
    tokenPolicy: options.tokenPolicy,
    preserveStaticLoad: useBudgetAwarePlan === false,
  });
  const artifactKeys = useBudgetAwarePlan
    ? selectedContextPlan.selectedArtifacts.map(artifact => artifact.key)
    : tierData.artifacts;

  for (const artifactKey of artifactKeys) {
    const artifactMeta = manifest.artifacts?.[artifactKey];
    if (!artifactMeta) {
      warnings.push(`Artifact meta for "${artifactKey}" not found in manifest.`);
      continue;
    }

    // Requirement: never include repo-full.xml unless tier is tier-5-full
    if (artifactKey === "repo-full" && tier !== "tier-5-full") {
      continue;
    }

    const artifactPath = path.isAbsolute(artifactMeta.path) 
      ? artifactMeta.path 
      : path.join(cortexDir, artifactMeta.path);

    if (!(await fs.pathExists(artifactPath))) {
      warnings.push(`Artifact file missing: ${artifactPath}`);
      continue;
    }

    let content = "";
    try {
      const raw = await fs.readFile(artifactPath, "utf8");
      content = raw.length > MAX_CONTENT_CHARS
        ? raw.slice(0, MAX_CONTENT_CHARS) + `\n\n... [truncated at ${MAX_CONTENT_CHARS} chars]`
        : raw;
    } catch (err) {
      warnings.push(`Failed to read artifact ${artifactKey}: ${err.message}`);
      continue;
    }

    results.push({
      key: artifactKey,
      path: artifactPath,
      type: artifactMeta.type || "unknown",
      sizeBytes: artifactMeta.sizeBytes,
      estimatedTokens: artifactMeta.estimatedTokens,
      category: artifactMeta.category || "unknown",
      flags: artifactMeta.flags || [],
      content,
    });
  }

  const response = {
    tier,
    requestedTier: tier,
    budget,
    selectedContextPlan,
    fitsBudget: budget.fitsBudget,
    overflowTokens: budget.overflowTokens,
    excludedArtifacts: selectedContextPlan.excludedArtifacts,
    escalationGuidance: budget.escalationGuidance,
    artifacts: results,
    warnings: warnings.length > 0 || budget.warnings.length > 0
      ? [...budget.warnings, ...warnings]
      : undefined
  };

  logContextLoad(resolvedRepo, {
    ...response,
    task: options.task,
    modelProfile: budget.modelProfile,
    budgetTokens: budget.budgetTokens,
    usableInputTokens: budget.usableInputTokens,
  });

  return response;
}

export async function getContextBudget(tier, repoPath = ".", options = {}) {
  const resolvedRepo = path.resolve(repoPath);
  const cortexDir = path.join(resolvedRepo, ".cortex");
  const manifestPath = path.join(cortexDir, "manifest.json");

  if (!(await fs.pathExists(manifestPath))) {
    throw new Error(
      `No .cortex/manifest.json found at ${cortexDir}. ` +
      "Run route_task or analyze_repo first."
    );
  }

  const manifest = await fs.readJson(manifestPath);
  const tierData = manifest.contextTiers?.[tier];
  if (!tierData) {
    const available = Object.keys(manifest.contextTiers || {}).join(", ");
    throw new Error(`Unknown tier "${tier}". Available: ${available}`);
  }

  const budget = buildTierBudget(manifest, tier, {
    modelProfile: options.modelProfile,
    budgetTokens: options.budgetTokens,
    tokenPolicy: options.tokenPolicy,
  });
  const selectedContextPlan = selectContextPlan(manifest, {
    requestedTier: tier,
    task: options.task,
    modelProfile: options.modelProfile,
    budgetTokens: options.budgetTokens,
    tokenPolicy: options.tokenPolicy,
  });
  return {
    ...budget,
    selectedContextPlan,
    excludedArtifacts: selectedContextPlan.excludedArtifacts,
  };
}
