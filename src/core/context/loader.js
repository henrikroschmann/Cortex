import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { logContextLoad } from "./history-telemetry.js";
import { getTierArtifacts } from "./task-routing.js";

function readTextIfSmall(path, maxBytes = 256_000) {
  if (!existsSync(path)) return null;
  const stat = statSync(path);
  if (stat.size > maxBytes) {
    return { omitted: true, reason: "artifact too large to inline", sizeBytes: stat.size };
  }
  return readFileSync(path, "utf8");
}

export async function loadContext(tier, repoPath = ".", options = {}) {
  const root = resolve(repoPath);
  const cortexDir = resolve(root, ".cortex");
  const manifestPath = resolve(cortexDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`manifest.json not found at ${manifestPath}`);
  }

  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const { tierData, artifacts, budget, selectedContextPlan } = getTierArtifacts(manifest, tier, {
    task: options.task,
    modelProfile: options.modelProfile,
    budgetTokens: options.budgetTokens,
    tokenPolicy: options.tokenPolicy,
    preserveStaticLoad: options.preserveStaticLoad === true,
  });
  const selectedArtifacts = Array.isArray(selectedContextPlan?.selectedArtifacts) && options.preserveStaticLoad !== true
    ? selectedContextPlan.selectedArtifacts
    : artifacts;
  const result = {
    tier,
    requestedTier: tier,
    tierDefinition: tierData || null,
    budget,
    selectedContextPlan,
    artifacts: selectedArtifacts.map(artifact => {
      const artifactPath = resolve(cortexDir, artifact.path);
      return {
        ...artifact,
        absolutePath: artifactPath,
        content: readTextIfSmall(artifactPath),
      };
    }),
  };

  logContextLoad(root, {
    tier,
    requestedTier: tier,
    task: options.task,
    modelProfile: budget?.modelProfile,
    budgetTokens: budget?.budgetTokens,
    usableInputTokens: budget?.usableInputTokens,
    selectedContextPlan,
    excludedArtifacts: selectedContextPlan?.excludedArtifacts || [],
    artifacts: result.artifacts,
  });

  return result;
}

export default {
  loadContext,
};
