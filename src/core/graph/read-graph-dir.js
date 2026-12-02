import { resolve } from "node:path";
import { readGraphSnapshot } from "./snapshot.js";
import { validateGraph } from "./validate-graph.js";

export function readGraphDir(graphDir = ".cortex/graph") {
  const dir = resolve(graphDir);
  const {nodes,edges,indexes,manifest,integrity}=readGraphSnapshot(dir);
  const graph = {
    nodes,
    edges,
    indexes,
    manifest,
    lifecycle: {
      version: manifest.version || "unknown",
      commit: manifest.commit || "unknown",
      currentCommit: "unknown",
      integrity,
      generatedAtUtc: manifest.generatedAtUtc || null,
      dirty: manifest.dirty === true,
      dirtyNodes: Array.isArray(manifest.dirtyNodes) ? manifest.dirtyNodes : [],
      stale: false,
      confidencePenalty: manifest.dirty === true ? 0.2 : 0,
      warnings: manifest.dirty === true ? ["Graph has dirty nodes from an incomplete or partial rebuild"] : [],
    },
  };
  graph.validation = validateGraph(graph);
  return graph;
}

export default {
  readGraphDir,
};
