import fsExtra from "fs-extra";
const { existsSync, readJsonSync } = fsExtra;
import { dirname, join, resolve } from "path";
import { getCurrentCommit, getWorktreeStatus } from "../repo-state.js";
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

export function loadGraph(graphDir = ".cortex/graph", options = {}) {
  const dir = resolve(graphDir);
  const repoRoot = options.repoRoot ? resolve(options.repoRoot) : repoRootFromGraphDir(dir);
  const nodes = readJsonIfExists(join(dir, "nodes.json"), []);
  const edges = readJsonIfExists(join(dir, "edges.json"), []);
  const manifest = readJsonIfExists(join(dir, "manifest.json"), {});
  const indexes = readJsonIfExists(join(dir, "indexes.json"), buildIndexes(nodes, edges, { dirtyNodes: manifest.dirtyNodes || [] }));
  const commit = getCurrentCommit(repoRoot) || "unknown";
  const worktreeStatus = commit === "unknown" ? "unknown" : getWorktreeStatus(repoRoot);

  const lifecycle = {
    version: manifest.version || "unknown",
    commit: manifest.commit || "unknown",
    currentCommit: commit,
    generatedAtUtc: manifest.generatedAtUtc || null,
    dirty: manifest.dirty === true || worktreeStatus === "dirty",
    worktreeStatus,
    dirtyNodes: Array.isArray(manifest.dirtyNodes) ? manifest.dirtyNodes : [],
    stale: commit !== "unknown" && manifest.commit !== commit,
    confidencePenalty: 0,
    warnings: [],
  };

  if (!manifest.coverage?.typescriptCalls?.files) {
    lifecycle.warnings.push("TypeScript direct-call coverage is unavailable");
  } else if (manifest.coverage.typescriptCalls.unresolved > 0) {
    lifecycle.warnings.push(`TypeScript direct-call coverage is partial: ${manifest.coverage.typescriptCalls.unresolved} unresolved call sites (including external/dynamic calls)`);
  }
  if (worktreeStatus === "unknown") {
    lifecycle.warnings.push("Repository worktree freshness could not be established");
  }
  if (worktreeStatus === "dirty") {
    lifecycle.warnings.push("Repository has uncommitted changes; graph is advisory");
  }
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
