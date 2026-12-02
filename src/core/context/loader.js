import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { existingArtifact } from "../security/paths.js";
import { readPublishedManifest, contentDigest } from "../analysis-snapshot.js";
import { logContextLoad } from "./history-telemetry.js";
import { getTierArtifacts } from "./task-routing.js";

function readManifest(root) {
  const cortexDir = resolve(root, ".cortex");
  const manifestPath = resolve(cortexDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`manifest.json not found at ${manifestPath}`);
  }

  return {
    cortexDir,
    manifestPath,
    manifest: readPublishedManifest(manifestPath),
  };
}

function readTextIfSmall(path, maxBytes) {
  if (!existsSync(path)) return null;
  const stat = statSync(path);
  if (stat.size > maxBytes) {
    return {
      omitted: true,
      reason: "artifact too large to inline",
      sizeBytes: stat.size,
    };
  }
  return readFileSync(path, "utf8");
}

export function getContextBudget(tier, repoPath = ".", options = {}) {
  const root = resolve(repoPath);
  const { manifest } = readManifest(root);
  const { tierData, artifacts, budget, selectedContextPlan } = getTierArtifacts(manifest, tier, {
    task: options.task,
    modelProfile: options.modelProfile,
    budgetTokens: options.budgetTokens,
    tokenPolicy: options.tokenPolicy,
    preserveStaticLoad: options.preserveStaticLoad === true,
  });

  return {
    ...budget,
    tier,
    requestedTier: tier,
    tierDefinition: tierData || null,
    budget,
    selectedContextPlan,
    fitsBudget: selectedContextPlan?.fitsBudget ?? budget?.fitsBudget ?? true,
    overflowTokens: selectedContextPlan?.overflowTokens ?? budget?.overflowTokens ?? 0,
    excludedArtifacts: selectedContextPlan?.excludedArtifacts || [],
    escalationGuidance: selectedContextPlan?.escalation?.guidance || budget?.escalationGuidance || null,
    warnings: [...new Set([...(budget?.warnings || []), ...(selectedContextPlan?.warnings || [])])],
    artifacts,
  };
}

export async function loadContext(tier, repoPath = ".", options = {}) {
  const root = resolve(repoPath);
  const { cortexDir, manifest: initialManifest } = readManifest(root);
  const budgetResult = getContextBudget(tier, root, options);
  const maxInlineBytes = Number.isFinite(options.maxInlineBytes)
    ? Math.max(0, Math.floor(options.maxInlineBytes))
    : 256_000;

  const selectedArtifacts = Array.isArray(budgetResult.selectedContextPlan?.selectedArtifacts)
    ? budgetResult.selectedContextPlan.selectedArtifacts
    : budgetResult.artifacts;
  const materializedArtifacts = selectedArtifacts.map(artifact => {
    const artifactPath = resolve(cortexDir, artifact.path);
    if (existsSync(artifactPath)) existingArtifact(cortexDir, artifactPath);
    return {
      ...artifact,
      absolutePath: artifactPath,
      content: readTextIfSmall(artifactPath, maxInlineBytes),
    };
  });

  if(contentDigest(readManifest(root).manifest)!==contentDigest(initialManifest)) throw Error("Analysis generation changed during context load");
  const result = {
    ...budgetResult,
    artifacts: materializedArtifacts,
  };

  logContextLoad(root, {
    tier,
    requestedTier: tier,
    task: options.task,
    modelProfile: budgetResult.budget?.modelProfile,
    budgetTokens: budgetResult.budget?.budgetTokens,
    usableInputTokens: budgetResult.budget?.usableInputTokens,
    selectedContextPlan: budgetResult.selectedContextPlan,
    excludedArtifacts: budgetResult.excludedArtifacts,
    artifacts: materializedArtifacts,
  });

  return result;
}

export default {
  getContextBudget,
  loadContext,
};
