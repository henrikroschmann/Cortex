import fsExtra from "fs-extra";
const { existsSync, readJsonSync } = fsExtra;
import { dirname, join, resolve } from "path";
import { spawnSync } from "child_process";
import { buildIndexes } from "./build-indexes.js";
import { validateGraph } from "./validate-graph.js";

function readJsonIfExists(filePath, fallback) {
  return existsSync(filePath) ? readJsonSync(filePath) : fallback;
}

function repoRootFromGraphDir(graphDir) {
  const absolute = resolve(graphDir);
  if (absolute.endsWith(`${join(".cortex", "graph")}`) || absolute.endsWith(`${join(".cortex-test", "graph")}`)) {
    return dirname(dirname(absolute));
  }
  return process.cwd();
}

function currentCommit(repoRoot) {
  try {
    const result = spawnSync("git", ["-C", repoRoot, "rev-parse", "HEAD"], { encoding: "utf8" });
    return result.status === 0 ? result.stdout.trim() : "unknown";
  } catch {
    return "unknown";
  }
}

export function loadGraph(graphDir = ".cortex/graph", options = {}) {
  const dir = resolve(graphDir);
  const repoRoot = options.repoRoot ? resolve(options.repoRoot) : repoRootFromGraphDir(dir);
  const nodes = readJsonIfExists(join(dir, "nodes.json"), []);
  const edges = readJsonIfExists(join(dir, "edges.json"), []);
  const manifest = readJsonIfExists(join(dir, "manifest.json"), {});
  const indexes = readJsonIfExists(join(dir, "indexes.json"), buildIndexes(nodes, edges, { dirtyNodes: manifest.dirtyNodes || [] }));
  const commit = currentCommit(repoRoot);

  const lifecycle = {
    version: manifest.version || "unknown",
    commit: manifest.commit || "unknown",
    currentCommit: commit,
    generatedAtUtc: manifest.generatedAtUtc || null,
    dirty: manifest.dirty === true,
    dirtyNodes: Array.isArray(manifest.dirtyNodes) ? manifest.dirtyNodes : [],
    stale: Boolean(manifest.commit && commit !== "unknown" && manifest.commit !== commit),
    confidencePenalty: 0,
    warnings: [],
  };

  if (lifecycle.stale) {
    lifecycle.confidencePenalty += 0.2;
    lifecycle.warnings.push(`Graph was built for commit ${lifecycle.commit} but current HEAD is ${commit}`);
  }
  if (lifecycle.dirty || lifecycle.dirtyNodes.length > 0) {
    lifecycle.confidencePenalty += 0.2;
    lifecycle.warnings.push("Graph has dirty nodes from an incomplete or partial rebuild");
  }

  const graph = { nodes, edges, indexes, manifest, lifecycle };
  const validation = validateGraph(graph);
  graph.validation = validation;
  return graph;
}
