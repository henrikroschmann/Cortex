import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process";
import { buildIndexes } from "../../../src/core/graph/build-indexes.js";
import { createProposalSkeleton, getProposalStatus, runProposalVerification, updateProposalApproval } from "../../../src/core/proposal.js";

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

function makeGraphDir() {
  const root = mkdtempSync(join(tmpdir(), "cortex-proposal-"));
  execFileSync("git", ["-C", root, "init", "-q"]);
  execFileSync("git", ["-C", root, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--allow-empty", "-qm", "fixture"]);
  const graphDir = join(root, ".cortex", "graph");
  fs.mkdirSync(graphDir, { recursive: true });
  const nodes = [
    { id: "file:src/a.ts", type: "file", file: "src/a.ts", location: { file: "src/a.ts" } },
    { id: "file:src/b.ts", type: "file", file: "src/b.ts", location: { file: "src/b.ts" } },
    { id: "symbol:a", type: "symbol", name: "a", file: "src/a.ts", location: { file: "src/a.ts" }, semantic: { role: "service" } },
    { id: "symbol:b", type: "symbol", name: "b", file: "src/b.ts", location: { file: "src/b.ts" }, semantic: { role: "service" } },
  ];
  const edges = [
    { id: "edge:contains:a", type: "contains", from: "file:src/a.ts", to: "symbol:a", confidence: 1 },
    { id: "edge:contains:b", type: "contains", from: "file:src/b.ts", to: "symbol:b", confidence: 1 },
    { id: "edge:calls", type: "calls", from: "symbol:a", to: "symbol:b", confidence: 0.9 },
  ];
  writeJson(join(graphDir, "nodes.json"), nodes);
  writeJson(join(graphDir, "edges.json"), edges);
  writeJson(join(graphDir, "indexes.json"), buildIndexes(nodes, edges));
  writeJson(join(graphDir, "manifest.json"), {
    version: "graph-v1",
    commit: "unknown",
    generatedAtUtc: "2026-05-01T00:00:00.000Z",
    dirty: false,
    dirtyNodes: [],
  });
  return { root, graphDir };
}

function writeCap(path, overrides = {}) {
  writeJson(path, {
    token_id: "cap_test",
    actor: "agent:cortex-planner",
    issued_by: "human:test",
    issued_at: "2026-05-01T00:00:00.000Z",
    expires_at: "2099-01-01T00:00:00.000Z",
    grants: [
      { operation: "read", resources: ["**"] },
      { operation: "trace_impact", resources: ["**"] },
      { operation: "propose_patch", resources: ["**"] },
      { operation: "verification:execute", resources: ["**", "proposal:*"] },
    ],
    verification_required: ["npm test"],
    constraints: { network: "deny", shell: "allow", allowed_commands: ["npm test"] },
    ...overrides,
  });
}

test("proposal skeleton includes graph and trace-impact evidence for known target", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  writeCap(capPath);

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
  });

  assert.equal(proposal.type, "evidence_first_proposal");
  assert.ok(proposal.evidence.some(item => item.type === "graph_node"));
  assert.ok(proposal.evidence.some(item => item.type === "trace_impact"));
  assert.ok(proposal.scope.includes("src/a.ts"));
  assert.ok(proposal.scope.includes("symbol:b"));
  assert.deepEqual(proposal.verification_plan, ["npm test"]);
  assert.ok(proposal.policy_context.authorization.every(item => item.allowed));
  assert.equal(proposal.policy_context.constraints.network, "deny");
});

test("proposal skeleton marks unknown targets as insufficient evidence", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  writeCap(capPath);
  const proposal = createProposalSkeleton({
    task: "change missing safely",
    target: "symbol:missing",
    graphDir,
    capabilityPath: capPath,
  });

  assert.equal(proposal.type, "insufficient_evidence");
  assert.ok(proposal.trace_impact.errors.includes("symbol not found"));
  assert.ok(proposal.assumptions.some(item => item.risk === "high"));
});

test("proposal skeleton is policy-blocked without required proposal grants", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  writeCap(capPath, { grants: [{ operation: "read", resources: ["**"] }] });

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
  });

  assert.equal(proposal.type, "policy_blocked");
  assert.ok(proposal.evidence.some(item => item.type === "authorization_denial"));
  assert.ok(proposal.policy_context.authorization.some(item => item.code === "resource_outside_capability"));
});

test("proposal directory output writes reviewable lifecycle artifacts", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  const outDir = join(root, ".cortex", "proposals");
  writeCap(capPath);

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
    outDir,
  });

  const proposalDir = join(outDir, proposal.proposal_id);
  for (const file of [
    "request.json",
    "context-pack.json",
    "evidence.json",
    "verification.json",
    "approval.json",
    "memory-update.proposed.json",
    "review-evidence.json",
  ]) {
    assert.equal(fs.existsSync(join(proposalDir, file)), true, `${file} should exist`);
  }

  const approval = JSON.parse(fs.readFileSync(join(proposalDir, "approval.json"), "utf8"));
  assert.equal(approval.status, "pending_scope");
  assert.equal(approval.memory_update_allowed, false);

  const memoryUpdate = JSON.parse(fs.readFileSync(join(proposalDir, "memory-update.proposed.json"), "utf8"));
  assert.equal(memoryUpdate.durable, false);
});

test("proposal approval lifecycle tracks scope and plan endorsement", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  const proposalsDir = join(root, ".cortex", "proposals");
  writeCap(capPath, { verification_required: ["node --version"], constraints: { shell: "allow", allowed_commands: ["node --version"] } });

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
    outDir: proposalsDir,
  });

  const initialStatus = getProposalStatus({ proposalsDir, proposalId: proposal.proposal_id });
  assert.equal(initialStatus.status, "pending_scope");
  assert.equal(initialStatus.memory_update_allowed, false);

  const scopeApproval = updateProposalApproval({
    proposalsDir,
    proposalId: proposal.proposal_id,
    status: "scope_approved",
    decision: "approved",
    decidedBy: "human:reviewer",
    notes: "Scope approved.",
    memoryUpdateAllowed: false,
  });

  assert.equal(scopeApproval.status, "scope_approved");
  assert.equal(scopeApproval.decision, "approved");
  assert.equal(scopeApproval.memory_update_allowed, false);

  assert.throws(() => updateProposalApproval({
    proposalsDir,
    proposalId: proposal.proposal_id,
    status: "approved",
    decision: "approved",
    decidedBy: "human:lead",
    notes: "Plan approved.",
    memoryUpdateAllowed: true,
  }), /must be verified/);

  const verification = runProposalVerification({ proposalsDir, proposalId: proposal.proposal_id, repoPath: root, capabilityPath: capPath });
  assert.equal(verification.status, "pass");
  assert.equal(verification.binding.status, "bound");

  const planApproval = updateProposalApproval({
    proposalsDir,
    proposalId: proposal.proposal_id,
    status: "approved",
    decision: "approved",
    decidedBy: "human:lead",
    notes: "Plan approved.",
    memoryUpdateAllowed: true,
  });

  assert.equal(planApproval.status, "approved");
  assert.equal(planApproval.memory_update_allowed, true);
});

test("proposal verification requires scope approval and verification capability", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  const proposalsDir = join(root, ".cortex", "proposals");
  writeCap(capPath, { verification_required: ["node --version"], constraints: { shell: "allow", allowed_commands: ["node --version"] } });

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
    outDir: proposalsDir,
  });

  assert.throws(() => runProposalVerification({
    proposalsDir,
    proposalId: proposal.proposal_id,
    repoPath: root,
    capabilityPath: capPath,
  }), /must be scope_approved/);

  updateProposalApproval({
    proposalsDir,
    proposalId: proposal.proposal_id,
    status: "scope_approved",
    decision: "approved",
    decidedBy: "human:reviewer",
    memoryUpdateAllowed: false,
  });

  const result = runProposalVerification({
    proposalsDir,
    proposalId: proposal.proposal_id,
    repoPath: root,
    capabilityPath: capPath,
  });

  assert.equal(result.status, "pass");
  assert.equal(result.counts.passed, 1);
  assert.equal(result.results[0].outcome, "passed");
  assert.equal(typeof result.results[0].duration_ms, "number");
  const status = getProposalStatus({ proposalsDir, proposalId: proposal.proposal_id });
  assert.equal(status.status, "verified");
  assert.equal(status.verification_status, "pass");
  assert.equal(status.verification_summary.passCount, 1);
  assert.ok(typeof status.review_summary.selectedTier === "string");
});

test("proposal verification blocks shell-denied and disallowed commands", () => {
  const { root, graphDir } = makeGraphDir();
  const proposalsDir = join(root, ".cortex", "proposals");
  const shellDeniedCap = join(root, "shell-denied.json");
  writeCap(shellDeniedCap, { verification_required: ["node --version"], constraints: { shell: "deny" } });

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: shellDeniedCap,
    outDir: proposalsDir,
  });
  updateProposalApproval({
    proposalsDir,
    proposalId: proposal.proposal_id,
    status: "scope_approved",
    decision: "approved",
    decidedBy: "human:reviewer",
    memoryUpdateAllowed: false,
  });

  const shellDenied = runProposalVerification({
    proposalsDir,
    proposalId: proposal.proposal_id,
    repoPath: root,
    capabilityPath: shellDeniedCap,
  });
  assert.equal(shellDenied.status, "blocked");
  assert.equal(shellDenied.blocked_reason.code, "shell_denied_by_capability");

  const commandDeniedCap = join(root, "command-denied.json");
  writeCap(commandDeniedCap, { verification_required: ["npm test"], constraints: { shell: "allow", allowed_commands: ["node --version"] } });
  const proposal2 = createProposalSkeleton({
    task: "change b safely",
    target: "symbol:b",
    graphDir,
    capabilityPath: commandDeniedCap,
    outDir: proposalsDir,
  });
  updateProposalApproval({
    proposalsDir,
    proposalId: proposal2.proposal_id,
    status: "scope_approved",
    decision: "approved",
    decidedBy: "human:reviewer",
    memoryUpdateAllowed: false,
  });

  const commandDenied = runProposalVerification({
    proposalsDir,
    proposalId: proposal2.proposal_id,
    repoPath: root,
    capabilityPath: commandDeniedCap,
  });
  assert.equal(commandDenied.status, "blocked");
  assert.equal(commandDenied.blocked_reason.code, "command_outside_capability");
});

test("proposal verification writes reviewer evidence for failed checks", () => {
  const { root, graphDir } = makeGraphDir();
  const capPath = join(root, "cap.json");
  const proposalsDir = join(root, ".cortex", "proposals");
  writeCap(capPath, {
    verification_required: ["node -e \"process.exit(2)\""],
    constraints: { shell: "allow", allowed_commands: ["node -e \"process.exit(2)\""] },
  });

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
    outDir: proposalsDir,
  });

  updateProposalApproval({
    proposalsDir,
    proposalId: proposal.proposal_id,
    status: "scope_approved",
    decision: "approved",
    decidedBy: "human:reviewer",
    memoryUpdateAllowed: false,
  });

  const result = runProposalVerification({
    proposalsDir,
    proposalId: proposal.proposal_id,
    repoPath: root,
    capabilityPath: capPath,
  });

  assert.equal(result.status, "fail");
  assert.equal(result.failure_reason.code, "non_zero_exit");
  assert.equal(result.results[0].failure.code, "non_zero_exit");

  const reviewEvidence = JSON.parse(fs.readFileSync(join(proposalsDir, proposal.proposal_id, "review-evidence.json"), "utf8"));
  assert.equal(reviewEvidence.verification.status, "fail");
  assert.equal(reviewEvidence.verification.failCount, 1);
  assert.equal(reviewEvidence.approval.status, "scope_approved");
});
