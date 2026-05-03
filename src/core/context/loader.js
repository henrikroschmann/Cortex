import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { getTierArtifacts } from "./task-routing.js";

function readTextIfSmall(path, maxBytes = 256_000) {
  if (!existsSync(path)) return null;
  const stat = statSync(path);
  if (stat.size > maxBytes) {
    return { omitted: true, reason: "artifact too large to inline", sizeBytes: stat.size };
  }
  return readFileSync(path, "utf8");
}

export async function loadContext(tier, repoPath = ".") {
  const root = resolve(repoPath);
  const cortexDir = resolve(root, ".cortex");
  const manifestPath = resolve(cortexDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error(`manifest.json not found at ${manifestPath}`);
  }

  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const { tierData, artifacts } = getTierArtifacts(manifest, tier);
  return {
    tier,
    tierDefinition: tierData || null,
    artifacts: artifacts.map(artifact => {
      const artifactPath = resolve(cortexDir, artifact.path);
      return {
        ...artifact,
        absolutePath: artifactPath,
        content: readTextIfSmall(artifactPath),
      };
    }),
  };
}

export default {
  loadContext,
};
