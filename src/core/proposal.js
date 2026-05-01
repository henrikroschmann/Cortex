import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { loadCapabilityToken } from "./capability-authorizer.js";
import { readGraphDir } from "./graph/read-graph-dir.js";
import { traceImpact } from "../tools/trace-impact/index.js";

function nodeFile(node) {
  return node?.file || node?.location?.file || node?.path || null;
}

function evidence(type, ref, reason, confidence = "medium", metadata = {}) {
  return { type, ref, reason, confidence, metadata };
}

function requiredScope(traceResult, targetNode) {
  const files = new Set();
  if (targetNode) files.add(nodeFile(targetNode));
  for (const item of traceResult.requiredContext || []) {
    if (item.file) files.add(item.file);
    if (item.nodeId) files.add(item.nodeId);
  }
  return [...files].filter(Boolean).sort();
}

function defaultVerificationPlan(token) {
  const tokenPlan = Array.isArray(token?.verification_required) ? token.verification_required : [];
  if (tokenPlan.length > 0) return tokenPlan;
  return [
    "Review generated evidence bundle",
    "Run tests covering the scoped files or impacted symbols",
  ];
}

function assumptionsFor(traceResult) {
  const assumptions = [];
  if (traceResult.errors.length > 0) {
    assumptions.push({
      assumption: "Proposal cannot identify a valid target symbol from the current graph.",
      risk: "high",
      required_verification: "Re-run cortex analyze or provide a valid graph symbol id.",
    });
  }
  if (traceResult.warnings.length > 0) {
    assumptions.push({
      assumption: "Graph evidence has warnings that may reduce proposal confidence.",
      risk: "medium",
      required_verification: "Inspect trace-impact warnings before implementation.",
    });
  }
  return assumptions;
}

export function createProposalSkeleton({
  task,
  target,
  graphDir = ".cortex/graph",
  capabilityPath,
  out,
  maxDepth = 4,
  minConfidence = 0.1,
  direction = "both",
} = {}) {
  const graph = readGraphDir(graphDir);
  const token = loadCapabilityToken(capabilityPath);
  const traceResult = traceImpact(graph, target, { maxDepth, minConfidence, direction });
  const targetNode = graph.indexes?.nodesById?.[target] || null;
  const proposalEvidence = [];

  if (targetNode) {
    proposalEvidence.push(evidence(
      "graph_node",
      targetNode.id,
      "Target symbol exists in generated graph",
      "high",
      { file: nodeFile(targetNode), node_type: targetNode.type }
    ));
  }

  proposalEvidence.push(evidence(
    "trace_impact",
    "embedded:trace-impact",
    traceResult.errors.length === 0
      ? "Trace-impact result determines review and verification scope"
      : "Trace-impact result records why proposal evidence is insufficient",
    traceResult.errors.length === 0 ? "high" : "low",
    {
      riskLevel: traceResult.riskLevel,
      confidence: traceResult.confidence,
      directImpactCount: traceResult.directImpact.length,
      indirectImpactCount: traceResult.indirectImpact.length,
      errors: traceResult.errors,
      warnings: traceResult.warnings,
    }
  ));

  proposalEvidence.push(evidence(
    "artifact",
    `${resolve(graphDir)}/manifest.json`,
    "Graph manifest identifies the analyzed repository state",
    graph.lifecycle?.stale ? "low" : "medium",
    { stale: graph.lifecycle?.stale === true, dirty: graph.lifecycle?.dirty === true }
  ));

  const proposal = {
    proposal_id: `prop_${new Date().toISOString().replace(/[-:.]/g, "").slice(0, 15)}`,
    type: traceResult.errors.length > 0 ? "insufficient_evidence" : "evidence_first_proposal",
    summary: String(task || ""),
    target,
    scope: requiredScope(traceResult, targetNode),
    risk: traceResult.errors.length > 0 ? "high" : traceResult.riskLevel,
    evidence: proposalEvidence,
    assumptions: assumptionsFor(traceResult),
    verification_plan: defaultVerificationPlan(token),
    trace_impact: traceResult,
    policy_context: token ? {
      capability_token: token.token_id,
      actor: token.actor,
      human_approval_required: token.human_approval_required === true,
    } : {
      capability_token: null,
      actor: null,
      human_approval_required: true,
    },
  };

  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(resolve(out), JSON.stringify(proposal, null, 2));
  }

  return proposal;
}

export default {
  createProposalSkeleton,
};
