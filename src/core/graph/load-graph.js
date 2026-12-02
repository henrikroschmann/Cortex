import { dirname, join, resolve } from "path";
import { getCurrentCommit, getWorktreeStatus } from "../repo-state.js";
import { captureAnalysisSubject, sameAnalysisSubject } from "../analysis-subject.js";
import { readGraphSnapshot } from "./snapshot.js";
import { validateGraph } from "./validate-graph.js";
import { analyzerIdentity, sameAnalyzerIdentity } from "../analyzer-identity.js";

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
  const {nodes,edges,indexes,manifest,integrity}=readGraphSnapshot(dir);
  const commit = getCurrentCommit(repoRoot) || "unknown";
  const worktreeStatus = commit === "unknown" ? "unknown" : getWorktreeStatus(repoRoot);

  const bound = Boolean(manifest.sourceSubject);
  const subjectMatches = bound && sameAnalysisSubject(manifest.sourceSubject, captureAnalysisSubject(repoRoot));

  const analyzerMismatch=Boolean(manifest.generationId)&&!sameAnalyzerIdentity(manifest.analyzer,analyzerIdentity());
  const lifecycle = {
    version: manifest.version || "unknown",
    commit: manifest.commit || "unknown",
    currentCommit: commit,
    generatedAtUtc: manifest.generatedAtUtc || null,
    dirty: manifest.dirty === true || (bound ? !subjectMatches : worktreeStatus === "dirty"),
    subjectMatches,
    worktreeStatus,
    integrity,
    dirtyNodes: Array.isArray(manifest.dirtyNodes) ? manifest.dirtyNodes : [],
    stale: analyzerMismatch || (commit !== "unknown" && manifest.commit !== commit) || (bound && !subjectMatches),
    analyzerMismatch,
    confidencePenalty: 0,
    warnings: [],
  };

  if (!manifest.coverage?.typescriptCalls?.files) {
    lifecycle.warnings.push("TypeScript direct-call coverage is unavailable");
  } else if (manifest.coverage.typescriptCalls.unresolved > 0) {
    lifecycle.warnings.push(`TypeScript call coverage is partial: ${manifest.coverage.typescriptCalls.unresolved} sites without internal graph edges (external, dynamic, unsupported or unresolved)`);
  }
  const csharp = manifest.coverage?.csharpCalls;
  if(manifest.coverage?.csharpSemantic?.mode==="source-only-v1") lifecycle.warnings.push("C# semantic analysis uses source-only compilation; project references, MSBuild configuration and runtime dispatch are not established.");
  if(manifest.coverage?.csharpWorkspace){const w=manifest.coverage.csharpWorkspace;lifecycle.warnings.push(`C# workspace: ${w.projectsLoaded} projects loaded, ${w.projectsFailed} failed, ${w.projectsWithErrors} with compilation errors, ${w.ambiguousFiles} ambiguous source files excluded; runtime dispatch not established.`);}
  if(csharp?.files) lifecycle.warnings.push(`C# call coverage is syntactic only: ${csharp.heuristic} local name matches; ${csharp.unresolved} unresolved invocation sites. Cross-file semantic dispatch is not resolved.`);
  if(manifest.coverage?.droppedDanglingEdges) lifecycle.warnings.push(`Graph generation excluded ${manifest.coverage.droppedDanglingEdges} edges with missing endpoints.`);
  if (worktreeStatus === "unknown") {
    lifecycle.warnings.push("Repository worktree freshness could not be established");
  }
  if (worktreeStatus === "dirty") {
    lifecycle.warnings.push(subjectMatches ? "Graph is bound to the current uncommitted source snapshot; advisory only" : "Repository has uncommitted changes; graph is advisory");
  }
  if (bound && !subjectMatches) lifecycle.warnings.push("Source snapshot changed or could not be verified; rebuild analysis");
  if(analyzerMismatch)lifecycle.warnings.push("Analysis analyzer identity is missing or incompatible; rebuild the snapshot.");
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
