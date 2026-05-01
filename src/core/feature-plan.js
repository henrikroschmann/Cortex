import fsExtra from "fs-extra";
const { ensureDirSync, existsSync, readdirSync, readJsonSync, writeJsonSync } = fsExtra;
import { dirname, join, resolve } from "path";
import { traceImpact } from "../tools/trace-impact/index.js";

function loadJson(path, fallback) {
  return existsSync(path) ? readJsonSync(path) : fallback;
}

function loadGraph(graphDir) {
  const dir = resolve(graphDir);
  return {
    nodes: loadJson(join(dir, "nodes.json"), []),
    edges: loadJson(join(dir, "edges.json"), []),
    indexes: loadJson(join(dir, "indexes.json"), null),
    lifecycle: loadJson(join(dir, "manifest.json"), {}),
  };
}

function loadPatternIds(patternsDir) {
  const dir = resolve(patternsDir);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter(file => /\.json$/i.test(file))
    .map(file => {
      try {
        return readJsonSync(join(dir, file)).patternId;
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

function fileForNode(node) {
  return node?.file || node?.location?.file || null;
}

function evidenceForNode(node, reason) {
  return {
    type: "graph-node",
    ref: node.id,
    file: fileForNode(node),
    reason,
    confidence: node.semantic?.confidence >= 0.8 ? "high" : "medium",
  };
}

function planFiles(graph, trace) {
  const nodeIds = new Set([
    trace.target || trace.symbol,
    ...(trace.directImpact || []).map(item => item.nodeId),
    ...(trace.indirectImpact || []).map(item => item.nodeId),
  ].filter(Boolean));

  return [...nodeIds]
    .map(nodeId => graph.indexes?.nodesById?.[nodeId] || graph.nodes.find(node => node.id === nodeId))
    .map(fileForNode)
    .filter(Boolean)
    .filter((file, index, all) => all.indexOf(file) === index)
    .sort();
}

export function createFeaturePlan({
  task,
  target,
  graphDir = ".cortex/graph",
  patternsDir = ".cortex/patterns",
  complianceReport = ".cortex/reports/architecture-compliance.json",
  out = ".cortex/feature-plan.json",
} = {}) {
  if (!task) throw new Error("feature plan task is required");
  if (!target) throw new Error("--target is required");

  const graph = loadGraph(graphDir);
  const architectureFacts = loadJson(join(resolve(graphDir), "facts.json"), { facts: [] });
  const trace = traceImpact(graph, target, { direction: "both", maxDepth: 4 });
  const targetNode = graph.indexes?.nodesById?.[target] || graph.nodes.find(node => node.id === target);
  const affectedFiles = planFiles(graph, trace);
  const report = loadJson(resolve(complianceReport), null);
  const factsForFiles = architectureFacts.facts.filter(fact => affectedFiles.includes(fact.file));
  const contractsTouched = report?.contracts?.map(contract => contract.contractId) || [];
  const eventsIntroduced = factsForFiles
    .filter(fact => fact.type === "event.publish" || fact.type === "event.subscribe")
    .map(fact => fact.object);

  const plan = {
    feature: task,
    target,
    generatedAtUtc: new Date().toISOString(),
    affectedGraph: {
      traceTarget: target,
      directImpactCount: trace.directImpact?.length || 0,
      indirectImpactCount: trace.indirectImpact?.length || 0,
      risk: trace.risk || null,
    },
    referencePatterns: loadPatternIds(patternsDir),
    filesToModify: affectedFiles,
    contractsTouched,
    eventsIntroduced: [...new Set(eventsIntroduced)],
    nfrRisks: report?.manual_review_required?.length
      ? ["Architecture compliance report contains manual review items."]
      : [],
    verificationPlan: [
      "Run npm test.",
      "Run cortex trace-impact for the target after implementation.",
      "Run cortex compliance check when ADR/NFR contracts exist.",
    ],
    docsToUpdate: contractsTouched.length ? ["docs/decisions or docs/nfr when behavior changes"] : [],
    openQuestions: trace.errors?.length
      ? trace.errors.map(error => `Trace impact issue: ${error}`)
      : [],
    evidence: [
      ...(targetNode ? [evidenceForNode(targetNode, "Feature target graph node.")] : []),
      ...factsForFiles.slice(0, 12).map(fact => ({
        type: "architecture-fact",
        ref: fact.id,
        file: fact.file,
        line: fact.line ?? null,
        reason: fact.reason,
        confidence: fact.confidence >= 0.8 ? "high" : "medium",
      })),
    ],
  };

  const targetPath = resolve(out);
  ensureDirSync(dirname(targetPath));
  writeJsonSync(targetPath, plan, { spaces: 2 });
  return plan;
}

export default {
  createFeaturePlan,
};
