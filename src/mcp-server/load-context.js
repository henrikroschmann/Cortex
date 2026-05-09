import fs from "fs-extra";
import path from "path";
import { buildTierBudget } from "../core/context/budget-profile.js";

// Cap any single artifact at 500,000 chars to stay within context windows
const MAX_CONTENT_CHARS = 500_000;

export async function loadContext(tier, repoPath = ".") {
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
  const budget = buildTierBudget(manifest, tier);

  for (const artifactKey of tierData.artifacts) {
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
      content,
    });
  }

  return {
    tier,
    budget,
    escalationGuidance: budget.escalationGuidance,
    artifacts: results,
    warnings: warnings.length > 0 || budget.warnings.length > 0
      ? [...budget.warnings, ...warnings]
      : undefined
  };
}

export async function getContextBudget(tier, repoPath = ".") {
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

  return buildTierBudget(manifest, tier);
}
