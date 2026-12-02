import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { captureSubject, evidenceBinding, digest } from "../../src/core/proposals/subject.js";
import { buildContextPack } from "../../src/core/context-pack.js";
import { acceptMemory, rejectMemory, listMemory } from "../../src/core/approved-memory.js";
import { buildIndexes } from "../../src/core/graph/build-indexes.js";
import { createProposalSkeleton } from "../../src/core/proposal.js";
import { traceImpact } from "../../src/tools/trace-impact/index.js";

const schemaDir = resolve("docs/schema");
const schemaCache = new Map();

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

function loadSchema(name) {
  if (!schemaCache.has(name)) {
    schemaCache.set(name, readJson(join(schemaDir, name)));
  }
  return schemaCache.get(name);
}

function typeOf(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function validateType(schemaType, value) {
  const actual = typeOf(value);
  const allowed = Array.isArray(schemaType) ? schemaType : [schemaType];
  if (actual === "number") return (allowed.includes("number") && Number.isFinite(value)) || (allowed.includes("integer") && Number.isInteger(value));
  return allowed.includes(actual);
}

function validate(schema, value, path = "$") {
  if (schema.$ref) {
    return validate(loadSchema(schema.$ref), value, path);
  }

  const errors = [];

  if (schema.type && !validateType(schema.type, value)) {
    return [`${path} expected ${JSON.stringify(schema.type)} but got ${typeOf(value)}`];
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path} below minimum ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path} above maximum ${schema.maximum}`);
  }

  if (schema.enum && !schema.enum.some(item => Object.is(item, value))) {
    errors.push(`${path} expected one of ${JSON.stringify(schema.enum)} but got ${JSON.stringify(value)}`);
  }

  if (typeOf(value) === "object") {
    for (const required of schema.required || []) {
      if (!Object.prototype.hasOwnProperty.call(value, required)) {
        errors.push(`${path}.${required} is required`);
      }
    }

    const properties = schema.properties || {};
    for (const [key, nested] of Object.entries(properties)) {
      if (Object.prototype.hasOwnProperty.call(value, key)) {
        errors.push(...validate(nested, value[key], `${path}.${key}`));
      }
    }

    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(properties, key)) {
          errors.push(`${path}.${key} is not allowed`);
        }
      }
    }
  }

  if (Array.isArray(value) && schema.items) {
    value.forEach((item, index) => {
      errors.push(...validate(schema.items, item, `${path}[${index}]`));
    });
  }

  return errors;
}

function assertValid(schemaName, value) {
  const errors = validate(loadSchema(schemaName), value);
  assert.deepEqual(errors, [], `${schemaName} errors:\n${errors.join("\n")}`);
}

function makeGraphDir(root) {
  const graphDir = join(root, ".cortex", "graph");
  fs.mkdirSync(graphDir, { recursive: true });
  const nodes = [
    { id: "file:src/a.ts", type: "file", file: "src/a.ts", location: { file: "src/a.ts" } },
    { id: "file:src/b.ts", type: "file", file: "src/b.ts", location: { file: "src/b.ts" } },
    { id: "symbol:a", type: "symbol", name: "a", file: "src/a.ts", location: { file: "src/a.ts" }, semantic: { role: "service" } },
    { id: "symbol:b", type: "symbol", name: "b", file: "src/b.ts", location: { file: "src/b.ts" }, semantic: { role: "service" } },
  ];
  const edges = [
    { id: "edge:contains:a", type: "contains", from: "file:src/a.ts", to: "symbol:a", attributes: {}, confidence: 1, evidence: [], flags: { async: false, crossBoundary: false } },
    { id: "edge:contains:b", type: "contains", from: "file:src/b.ts", to: "symbol:b", attributes: {}, confidence: 1, evidence: [], flags: { async: false, crossBoundary: false } },
    { id: "edge:calls", type: "calls", from: "symbol:a", to: "symbol:b", attributes: {}, confidence: 0.9, evidence: [], flags: { async: false, crossBoundary: false } },
  ];
  const indexes = buildIndexes(nodes, edges);
  const manifest = {
    version: "graph-v1",
    commit: "unknown",
    generatedAtUtc: "2026-05-01T00:00:00.000Z",
    dirty: false,
    dirtyNodes: [],
  };

  writeJson(join(graphDir, "nodes.json"), nodes);
  writeJson(join(graphDir, "edges.json"), edges);
  writeJson(join(graphDir, "indexes.json"), indexes);
  writeJson(join(graphDir, "manifest.json"), manifest);
  return { graphDir, graph: { nodes, edges, indexes, lifecycle: manifest }, manifest };
}

function writeCapability(path) {
  writeJson(path, {
    token_id: "cap_test",
    actor: "agent:cortex-planner",
    issued_by: "human:test",
    issued_at: "2026-05-01T00:00:00.000Z",
    expires_at: "2099-01-01T00:00:00.000Z",
    grants: [
      { operation: "read", resources: ["**", "memory:*"] },
      { operation: "trace_impact", resources: ["**"] },
      { operation: "propose_patch", resources: ["**"] },
      { operation: "verification:execute", resources: ["**", "proposal:*"] },
      { operation: "memory:write", resources: ["**", "memory:*", "proposal:*"] },
    ],
    constraints: { network: "deny", shell: "allow", denied_paths: [], allowed_commands: ["npm test"] },
    verification_required: ["npm test"],
    human_approval_required: true,
  });
}

test("schema fixture validates integer bounds without weakening numeric constraints",()=>{
  const schema={type:"integer",minimum:0,maximum:5};
  assert.deepEqual(validate(schema,3),[]);
  assert.ok(validate(schema,1.5).length);
  assert.ok(validate(schema,-1).length);
  assert.ok(validate(schema,6).length);
});

test("runtime artifacts validate against documented schemas", () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-schema-contracts-"));
  const { graphDir, graph, manifest } = makeGraphDir(root);
  const capPath = join(root, "cap.json");
  const proposalsDir = join(root, ".cortex", "proposals");
  const memoryDir = join(root, ".cortex", "memory");
  writeCapability(capPath);

  for (const node of graph.nodes) assertValid("graph-node.schema.json", node);
  for (const edge of graph.edges) assertValid("graph-edge.schema.json", edge);
  assertValid("architecture-fact.schema.json", {
    id: "fact:event.publish:1",
    type: "event.publish",
    subject: "symbol:a",
    object: "DeviceUpdated",
    file: "src/a.ts",
    line: 3,
    span: null,
    extractor: "test",
    confidence: 0.9,
    evidenceText: "publish DeviceUpdated",
    reason: "test evidence",
  });
  assertValid("architecture-facts.schema.json", {
    version: "architecture-facts-v2",
    generatedAtUtc: "2026-05-01T00:00:00.000Z",
    facts: [],
  });
  assertValid("detector-result.schema.json", {
    detector: "event-publisher-requires-outbox",
    status: "unknown",
    evidence: [],
    confidence: 0.2,
    reason: "No event publisher facts were found.",
  });
  assertValid("feature-plan.schema.json", {
    feature: "Add reminder flow",
    filesToModify: ["src/reminders.ts"],
    contractsTouched: [],
    verificationPlan: ["npm test"],
  });
  assertValid("compliance-report.schema.json", {
    generatedAtUtc: "2026-05-01T00:00:00.000Z",
    repo: root,
    status: "unknown",
    contracts: [],
    summary: { total: 0, pass: 0, fail: 0, unknown: 0 },
  });
  assertValid("pattern-package.schema.json", {
    patternId: "pattern:work-item.v1",
    name: "Work item",
    sourceService: "WorkItemService",
    sourceEvidence: [],
    roles: {},
    verificationPlan: ["npm test"],
    forbiddenShortcuts: [],
  });
  assertValid("service-blueprint.schema.json", {
    blueprintId: "service:reminder.v1",
    name: "ReminderService",
    sourcePattern: "pattern:work-item.v1",
    scaffoldPlan: [],
    filesToCreate: [],
    filesToModify: [],
    interfacesToImplement: [],
    eventsToPublish: [],
    eventsToSubscribe: [],
    dataEntities: [],
    configurationKeys: [],
    featureFlags: [],
    observability: [],
    tests: [],
    adrNfrChecks: [],
    manualReviewRequired: [],
    sectionConfidence: {},
    requiredTests: ["npm test"],
    verificationPlan: ["npm test"],
    guardrails: [],
    status: "plan_only",
  });
  assertValid("verification-plan.schema.json", {
    commands: ["npm test"],
    acceptanceCriteria: ["tests pass"],
  });
  assertValid("graph-indexes.schema.json", graph.indexes);
  assertValid("graph-manifest.schema.json", manifest);

  const trace = traceImpact(graph, "symbol:a", { direction: "both" });
  assertValid("trace-impact.schema.json", trace);

  const context = buildContextPack({
    task: "change a safely",
    graphDir,
    capabilityPath: capPath,
  });
  assertValid("context-pack.schema.json", context);
  for (const entry of context.audit) assertValid("authorization-audit-entry.schema.json", entry);

  const proposal = createProposalSkeleton({
    task: "change a safely",
    target: "symbol:a",
    graphDir,
    capabilityPath: capPath,
    outDir: proposalsDir,
  });
  assertValid("proposal.schema.json", proposal);

  const proposalDir = join(proposalsDir, proposal.proposal_id);
  assertValid("proposal-request.schema.json", readJson(join(proposalDir, "request.json")));
  assertValid("context-pack.schema.json", readJson(join(proposalDir, "context-pack.json")));
  assertValid("proposal-evidence.schema.json", readJson(join(proposalDir, "evidence.json")));
  assertValid("proposal-verification.schema.json", readJson(join(proposalDir, "verification.json")));
  assertValid("approval.schema.json", readJson(join(proposalDir, "approval.json")));
  assertValid("memory-update-proposed.schema.json", readJson(join(proposalDir, "memory-update.proposed.json")));
  assertValid("review-evidence.schema.json", readJson(join(proposalDir, "review-evidence.json")));

  execFileSync("git", ["-C", root, "init", "-q"]);
  execFileSync("git", ["-C", root, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "--allow-empty", "-qm", "schema fixture"]);
  const subject = captureSubject(root);
  const plan = ["npm test"];
  const approvalPath = join(proposalDir, "approval.json");
  writeJson(approvalPath, {
    proposal_id: proposal.proposal_id,
    status: "approved",
    approval_required: true,
    decision: "approved",
    decision_id: "approval_test",
    decided_by: "human:test",
    decided_at: "2026-05-01T00:00:00.000Z",
    notes: "approved for schema contract test",
    scope_digest: digest({request:readJson(join(proposalDir,"request.json")),plan,memory:readJson(join(proposalDir,"memory-update.proposed.json"))}),
    reason: "",
    memory_update_allowed: true,
  });
  assertValid("approval.schema.json", readJson(approvalPath));
  writeJson(join(proposalDir, "verification.json"), {
    proposal_id: proposal.proposal_id,
    plan: ["npm test"],
    constraints: {},
    status: "pass",
  });
  writeJson(join(proposalDir, "verification-result.json"), {
    proposal_id: proposal.proposal_id,
    success: true,
    status: "pass",
    summary: "Verification passed for 1 command(s).",
    binding: evidenceBinding({before:subject,after:subject,plan,token:{}}),
    commands: ["npm test"],
    results: [{
      command: "npm test",
      status: 0,
      signal: null,
      error: null,
      outcome: "passed",
      started_at: "2026-05-01T00:00:00.000Z",
      duration_ms: 1000,
      stdout_excerpt: "",
      stdout_truncated: false,
      stdout_length: 0,
      stderr_excerpt: "",
      stderr_truncated: false,
      stderr_length: 0,
      failure: null,
    }],
    counts: {
      total: 1,
      passed: 1,
      failed: 0,
    },
    total_duration_ms: 1000,
    failure_reason: null,
    verified_at: "2026-05-01T00:00:01.000Z",
  });
  assertValid("verification-result.schema.json", readJson(join(proposalDir, "verification-result.json")));

  acceptMemory({ proposalId: proposal.proposal_id, proposalsDir, memoryDir, capabilityPath: capPath });
  const listed = listMemory({ memoryDir });
  assert.equal(listed.accepted.length, 1);
  assertValid("memory-entry.schema.json", listed.accepted[0]);
  assert.ok(listed.audit.length > 0);
  assertValid("memory-audit-record.schema.json", listed.audit[0]);

  const rejectedProposal = createProposalSkeleton({
    task: "change b safely",
    target: "symbol:b",
    graphDir,
    capabilityPath: capPath,
    outDir: proposalsDir,
  });
  rejectMemory({ proposalId: rejectedProposal.proposal_id, proposalsDir, memoryDir, capabilityPath: capPath });
  const afterReject = listMemory({ memoryDir });
  assert.equal(afterReject.rejected.length, 1);
  assertValid("rejected-memory-record.schema.json", afterReject.rejected[0]);
});
