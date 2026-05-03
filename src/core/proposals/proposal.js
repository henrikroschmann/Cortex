import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createCapabilityAuthorizer, loadCapabilityToken } from "../capabilities/authorizer.js";
import { buildContextPack } from "../context/pack.js";
import { readGraphDir } from "../graph/read-graph-dir.js";
import { traceImpact } from "../../tools/trace-impact/index.js";

const FINAL_APPROVAL_STATES = new Set(["approved", "rejected"]);

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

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

function asArray(value) {
  return Array.isArray(value) ? value : [];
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

function authorizeProposalOperation({ token, actor, operation, proposalId, scope = [], request = {} }) {
  const authorizer = createCapabilityAuthorizer();
  const resources = [
    `proposal:${proposalId}`,
    request.target,
    request.target ? `symbol:${request.target}` : null,
    ...asArray(scope),
  ].filter(Boolean);
  return authorizeAny({
    authorizer,
    actor,
    token,
    operation,
    resources,
    invocation: {
      proposalId,
      target: request.target,
      resourceId: proposalId,
      path: asArray(scope).find(item => String(item).includes("/")),
    },
  });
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

function proposalDir(proposalsDir, proposalId) {
  return resolve(proposalsDir, proposalId);
}

function loadProposalFiles(proposalsDir, proposalId) {
  const dir = proposalDir(proposalsDir, proposalId);
  return {
    dir,
    request: readJson(join(dir, "request.json")),
    approval: readJson(join(dir, "approval.json")),
    verification: existsSync(join(dir, "verification.json")) ? readJson(join(dir, "verification.json")) : null,
    memoryUpdate: readJson(join(dir, "memory-update.proposed.json")),
  };
}

function transitionApproval({ approval, verification, status }) {
  const current = approval.status;
  if (current === "rejected") {
    throw new Error(`proposal ${approval.proposal_id} is rejected`);
  }
  if (current === "approved" && status !== "approved") {
    throw new Error(`proposal ${approval.proposal_id} is already approved`);
  }

  if (status === "scope_approved" && current !== "pending_scope") {
    throw new Error(`proposal ${approval.proposal_id} must be pending_scope before scope approval`);
  }
  if (status === "approved") {
    if (current !== "verified") {
      throw new Error(`proposal ${approval.proposal_id} must be verified before plan approval`);
    }
    if (verification?.status !== "pass") {
      throw new Error(`proposal ${approval.proposal_id} verification must pass before plan approval`);
    }
  }
}

function updateProposalApproval({ proposalsDir = ".cortex/proposals", proposalId, status, decision, decidedBy, notes, memoryUpdateAllowed, reason }) {
  const files = loadProposalFiles(proposalsDir, proposalId);
  const approval = { ...files.approval };
  const now = new Date().toISOString();

  if (status !== undefined) {
    transitionApproval({ approval, verification: files.verification, status });
  }

  if (status !== undefined) approval.status = status;
  if (decision !== undefined) approval.decision = decision;
  if (decidedBy !== undefined) approval.decided_by = decidedBy;
  if (notes !== undefined) approval.notes = notes;
  if (reason !== undefined) approval.reason = reason;
  if (memoryUpdateAllowed !== undefined) approval.memory_update_allowed = memoryUpdateAllowed;
  if ((approval.status === "approved" || approval.status === "rejected") && !approval.decided_at) approval.decided_at = now;

  writeJson(join(files.dir, "approval.json"), approval);
  return approval;
}

function blockedVerificationResult({ proposalId, files, reason, code = "verification_blocked", commands = [] }) {
  const resultSummary = {
    proposal_id: proposalId,
    success: false,
    status: "blocked",
    summary: reason,
    commands,
    results: [],
    blocked_reason: { code, reason },
    verified_at: new Date().toISOString(),
  };
  writeJson(join(files.dir, "verification-result.json"), resultSummary);
  if (files.verification) {
    writeJson(join(files.dir, "verification.json"), { ...files.verification, status: "blocked" });
  }
  return resultSummary;
}

function runVerificationCommand(command, repoPath, timeoutMs = 120000) {
  const result = spawnSync(command, [], {
    cwd: resolve(repoPath),
    shell: true,
    encoding: "utf8",
    timeout: timeoutMs,
    windowsHide: true,
  });

  return {
    command,
    status: result.status,
    signal: result.signal || null,
    error: result.error ? String(result.error.message) : null,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
  };
}

function runProposalVerification({ proposalsDir = ".cortex/proposals", proposalId, repoPath = ".", timeoutMs = 120000, capabilityPath, actor } = {}) {
  const files = loadProposalFiles(proposalsDir, proposalId);
  const approval = files.approval;
  const verification = files.verification;
  const token = loadCapabilityToken(capabilityPath);
  const effectiveActor = actor || token?.actor || files.request?.actor || null;

  if (!approval) throw new Error(`approval.json not found for proposal ${proposalId}`);
  if (approval.status !== "scope_approved") {
    throw new Error(`proposal ${proposalId} must be scope_approved before verification`);
  }
  if (!verification || !Array.isArray(verification.plan) || verification.plan.length === 0) {
    throw new Error(`no verification plan available for proposal ${proposalId}`);
  }

  const auth = authorizeProposalOperation({
    token,
    actor: effectiveActor,
    operation: "verification:execute",
    proposalId,
    scope: files.memoryUpdate?.entries?.flatMap(entry => entry.scope || []),
    request: files.request,
  });
  if (!auth.allowed) {
    return blockedVerificationResult({
      proposalId,
      files,
      commands: verification.plan,
      code: auth.code,
      reason: auth.reason,
    });
  }

  if (token?.constraints?.shell === "deny") {
    return blockedVerificationResult({
      proposalId,
      files,
      commands: verification.plan,
      code: "shell_denied_by_capability",
      reason: "capability token denies shell verification",
    });
  }

  const allowedCommands = token?.constraints?.allowed_commands;
  if (Array.isArray(allowedCommands)) {
    const deniedCommand = verification.plan.find(command => !allowedCommands.includes(command));
    if (deniedCommand) {
      return blockedVerificationResult({
        proposalId,
        files,
        commands: verification.plan,
        code: "command_outside_capability",
        reason: `verification command is not allowed: ${deniedCommand}`,
      });
    }
  }

  const commandResults = verification.plan.map(command => runVerificationCommand(command, repoPath, timeoutMs));
  const failedCount = commandResults.filter(r => r.status !== 0 || (r.status === null && r.error)).length;
  const status = failedCount === 0 ? "pass" : "fail";

  const resultSummary = {
    proposal_id: proposalId,
    success: failedCount === 0,
    status,
    summary: failedCount === 0
      ? `Verification passed for ${commandResults.length} command(s).`
      : `Verification failed for ${failedCount} of ${commandResults.length} command(s).`,
    commands: verification.plan,
    results: commandResults,
    verified_at: new Date().toISOString(),
  };

  writeJson(join(files.dir, "verification-result.json"), resultSummary);
  writeJson(join(files.dir, "verification.json"), { ...verification, status });
  if (status === "pass") {
    writeJson(join(files.dir, "approval.json"), { ...approval, status: "verified" });
  }

  return resultSummary;
}

function readProposal({ proposalsDir = ".cortex/proposals", proposalId } = {}) {
  const files = loadProposalFiles(proposalsDir, proposalId);
  return {
    proposal_id: proposalId,
    request: files.request,
    approval: files.approval,
    verification: files.verification,
    verification_result: existsSync(join(files.dir, "verification-result.json")) ? readJson(join(files.dir, "verification-result.json")) : null,
    memory_update: files.memoryUpdate,
    proposal_dir: files.dir,
  };
}

function getProposalStatus({ proposalsDir = ".cortex/proposals", proposalId } = {}) {
  const files = loadProposalFiles(proposalsDir, proposalId);
  return {
    proposal_id: proposalId,
    status: files.approval.status,
    decision: files.approval.decision,
    decided_by: files.approval.decided_by,
    decided_at: files.approval.decided_at,
    notes: files.approval.notes,
    reason: files.approval.reason || null,
    memory_update_allowed: files.approval.memory_update_allowed ?? false,
    verification_status: files.verification?.status || null,
    proposal_dir: files.dir,
  };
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
    approval_required: proposal.policy_context.human_approval_required,
    status: "pending_scope",
    decision: null,
    decided_by: null,
    decided_at: null,
    notes: "",
    reason: "",
    memory_update_allowed: false,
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

export { readProposal, getProposalStatus, updateProposalApproval, runProposalVerification };

export default {
  createProposalSkeleton,
  readProposal,
  getProposalStatus,
  updateProposalApproval,
  runProposalVerification,
};
