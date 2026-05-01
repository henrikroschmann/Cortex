import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildIndexes } from "./build-indexes.js";
import { validateGraph } from "./validate-graph.js";

function readJsonIfExists(filePath, fallback) {
  if (!existsSync(filePath)) return fallback;
  return JSON.parse(readFileSync(filePath, "utf8"));
}

export function readGraphDir(graphDir = ".cortex/graph") {
  const dir = resolve(graphDir);
  const nodes = readJsonIfExists(join(dir, "nodes.json"), []);
  const edges = readJsonIfExists(join(dir, "edges.json"), []);
  const manifest = readJsonIfExists(join(dir, "manifest.json"), {});
  const indexes = readJsonIfExists(join(dir, "indexes.json"), buildIndexes(nodes, edges, {
    dirtyNodes: manifest.dirtyNodes || [],
  }));
  const graph = {
    nodes,
    edges,
    indexes,
    manifest,
    lifecycle: {
      version: manifest.version || "unknown",
      commit: manifest.commit || "unknown",
      currentCommit: "unknown",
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
