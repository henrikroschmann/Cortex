import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createCapabilityAuthorizer, loadCapabilityToken } from "./capability-authorizer.js";
import { buildContextPack } from "./context-pack.js";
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

function targetResourceCandidates(target, targetNode) {
  const file = nodeFile(targetNode);
  return [
    target,
    targetNode?.id,
    targetNode?.name,
    targetNode?.name ? `symbol:${targetNode.name}` : null,
    targetNode?.name ? `res:symbol:${targetNode.name}` : null,
    file,
    file ? `file:${file}` : null,
    file ? `res:file:${file}` : null,
  ].filter(Boolean);
}

function authorizeAny({ authorizer, actor, token, operation, resources, invocation }) {
  let finalDecision = { allowed: false, code: "resource_outside_capability", reason: "resource outside capability" };
  for (const resource of resources) {
    const decision = authorizer.authorize({ actor, operation, resource, token, invocation: { ...invocation, resource } });
    if (decision.allowed) return { ...decision, resource, operation };
    finalDecision = { ...decision, resource, operation };
  }
  return finalDecision;
}

function proposalPolicyContext(token, actor, authorization = []) {
  return token ? {
    capability_token: token.token_id,
    actor,
    human_approval_required: token.human_approval_required === true,
    constraints: {
      network: token.constraints?.network || null,
      shell: token.constraints?.shell || null,
      denied_paths: Array.isArray(token.constraints?.denied_paths) ? token.constraints.denied_paths : [],
    },
    authorization,
  } : {
    capability_token: null,
    actor,
    human_approval_required: true,
    constraints: { network: null, shell: null, denied_paths: [] },
    authorization,
  };
}

function policyBlockedProposal({ proposalId, task, target, token, actor, authorization, traceResult, targetNode, graphDir }) {
  const denied = authorization.filter(item => !item.allowed);
  const proposalEvidence = [
    evidence(
      "authorization_denial",
      denied.map(item => `${item.operation}:${item.resource}`).join(","),
      "Capability token does not authorize required proposal operations",
      "high",
      { denied }
    ),
  ];

  if (traceResult) {
    proposalEvidence.push(evidence(
      "trace_impact",
      "embedded:trace-impact",
      "Trace-impact was computed for policy-blocked proposal review context",
      traceResult.errors.length === 0 ? "medium" : "low",
      { errors: traceResult.errors, warnings: traceResult.warnings }
    ));
  }

  if (targetNode) {
    proposalEvidence.push(evidence(
      "graph_node",
      targetNode.id,
      "Target symbol exists in generated graph",
      "high",
      { file: nodeFile(targetNode), node_type: targetNode.type }
    ));
  }

  return {
    proposal_id: proposalId,
    type: "policy_blocked",
    summary: String(task || ""),
    target,
    scope: traceResult ? requiredScope(traceResult, targetNode) : [],
    risk: "high",
    evidence: proposalEvidence,
    assumptions: [{
      assumption: "Required capability grants are missing or denied.",
      risk: "high",
      required_verification: "Issue a capability token with trace_impact and propose_patch grants for the target scope.",
    }],
    verification_plan: defaultVerificationPlan(token),
    trace_impact: traceResult,
    policy_context: proposalPolicyContext(token, actor, authorization),
    graph_dir: resolve(graphDir),
  };
}

function proposedMemoryEntries(proposal) {
  if (proposal.type !== "evidence_first_proposal") return [];
  return [{
    id: `mem_${proposal.proposal_id}`,
    type: "proposal_outcome",
    scope: proposal.scope,
    claim: `Proposal '${proposal.summary}' should be reviewed as an evidence-first change for ${proposal.target}.`,
    source_proposal: proposal.proposal_id,
    verification: proposal.verification_plan,
    confidence: proposal.risk === "low" ? "high" : "medium",
    review_after: null,
    invalidates_when: [
      "graph target changes",
      "verification plan changes",
      "human reviewer rejects proposal",
    ],
  }];
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2));
}

function writeProposalDirectory({ proposal, outDir, task, target, graphDir, capabilityPath, actor }) {
  if (!outDir) return null;

  const proposalDir = resolve(outDir, proposal.proposal_id);
  const contextPack = buildContextPack({
    task,
    graphDir,
    capabilityPath,
    actor,
  });
  const approval = {
    proposal_id: proposal.proposal_id,
    status: "pending",
    decision: null,
    decided_by: null,
    decided_at: null,
    notes: "",
  };
  const memoryUpdate = {
    proposal_id: proposal.proposal_id,
    status: "proposed",
    durable: false,
    entries: proposedMemoryEntries(proposal),
  };

  writeJson(join(proposalDir, "request.json"), {
    proposal_id: proposal.proposal_id,
    task: String(task || ""),
    target,
    actor: proposal.policy_context.actor,
    capability_token: proposal.policy_context.capability_token,
    generated_at: proposal.generated_at,
  });
  writeJson(join(proposalDir, "context-pack.json"), contextPack);
  writeJson(join(proposalDir, "evidence.json"), {
    proposal_id: proposal.proposal_id,
    type: proposal.type,
    evidence: proposal.evidence,
    assumptions: proposal.assumptions,
    trace_impact: proposal.trace_impact,
    denied_resources: proposal.policy_context.authorization.filter(item => !item.allowed),
  });
  writeJson(join(proposalDir, "verification.json"), {
    proposal_id: proposal.proposal_id,
    plan: proposal.verification_plan,
    constraints: proposal.policy_context.constraints,
    status: "not_run",
  });
  writeJson(join(proposalDir, "approval.json"), approval);
  writeJson(join(proposalDir, "memory-update.proposed.json"), memoryUpdate);

  return proposalDir;
}

export function createProposalSkeleton({
  task,
  target,
  graphDir = ".cortex/graph",
  capabilityPath,
  out,
  outDir,
  actor,
  maxDepth = 4,
  minConfidence = 0.1,
  direction = "both",
} = {}) {
  const graph = readGraphDir(graphDir);
  const token = loadCapabilityToken(capabilityPath);
  const effectiveActor = actor || token?.actor || "agent:cortex-planner";
  const authorizer = createCapabilityAuthorizer();
  const traceResult = traceImpact(graph, target, { maxDepth, minConfidence, direction });
  const targetNode = graph.indexes?.nodesById?.[target] || null;
  const proposalId = `prop_${new Date().toISOString().replace(/[-:.]/g, "").slice(0, 15)}`;
  const resources = targetResourceCandidates(target, targetNode);
  const invocation = { target, nodeId: targetNode?.id, file: nodeFile(targetNode), path: nodeFile(targetNode) };
  const authorization = [
    authorizeAny({ authorizer, actor: effectiveActor, token, operation: "trace_impact", resources, invocation }),
    authorizeAny({ authorizer, actor: effectiveActor, token, operation: "propose_patch", resources, invocation }),
  ];

  let proposal;
  if (authorization.some(item => !item.allowed)) {
    proposal = policyBlockedProposal({
      proposalId,
      task,
      target,
      token,
      actor: effectiveActor,
      authorization,
      traceResult,
      targetNode,
      graphDir,
    });
  } else {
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

    proposal = {
      proposal_id: proposalId,
      type: traceResult.errors.length > 0 ? "insufficient_evidence" : "evidence_first_proposal",
      summary: String(task || ""),
      target,
      scope: requiredScope(traceResult, targetNode),
      risk: traceResult.errors.length > 0 ? "high" : traceResult.riskLevel,
      evidence: proposalEvidence,
      assumptions: assumptionsFor(traceResult),
      verification_plan: defaultVerificationPlan(token),
      trace_impact: traceResult,
      policy_context: proposalPolicyContext(token, effectiveActor, authorization),
      graph_dir: resolve(graphDir),
    };
  }

  proposal.generated_at = new Date().toISOString();

  if (out) {
    writeJson(resolve(out), proposal);
  }

  const proposalDir = writeProposalDirectory({ proposal, outDir, task, target, graphDir, capabilityPath, actor: effectiveActor });
  if (proposalDir) proposal.proposal_dir = proposalDir;

  return proposal;
}

export default {
  createProposalSkeleton,
};
