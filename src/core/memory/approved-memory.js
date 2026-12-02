import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { recordDirectory } from "../security/paths.js";
import { assertFreshEvidence, digest } from "../proposals/subject.js";
import { rankMemory } from "./retrieval.js";
import { createCapabilityAuthorizer, loadCapabilityToken } from "../capabilities/authorizer.js";

const ACCEPTED_FILE = "accepted-memory.jsonl";
const REJECTED_FILE = "rejected-proposals.jsonl";
const INVALIDATED_FILE = "invalidated-memory.jsonl";
const STALE_FILE = "stale-memory.json";
const AUDIT_FILE = "memory-audit.jsonl";

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function readJsonl(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map(line => JSON.parse(line));
}

function appendJsonl(path, value) {
  mkdirSync(resolve(path, ".."), { recursive: true });
  appendFileSync(path, `${JSON.stringify(value)}\n`);
}

function appendAudit(memoryDir, record) {
  const root = resolve(memoryDir);
  const auditRecord = {
    ...record,
    timestamp: new Date().toISOString(),
  };
  appendJsonl(join(root, AUDIT_FILE), auditRecord);
  return auditRecord;
}

function readInvalidated(path) {
  return readJsonl(path).map(entry => entry.id);
}

function readStale(path) {
  if (!existsSync(path)) return [];
  const value = readJson(path);
  return Array.isArray(value.entries) ? value.entries : [];
}

function appendInvalidationEntry({ entryId, memoryDir = ".cortex/memory", reason = "invalidated by reviewer", invalidatedBy = "human:cli" } = {}) {
  const root = resolve(memoryDir);
  const invalidatedPath = join(root, INVALIDATED_FILE);
  const record = {
    id: entryId,
    invalidated_at: new Date().toISOString(),
    invalidated_by: invalidatedBy,
    reason,
  };
  mkdirSync(root, { recursive: true });
  appendJsonl(invalidatedPath, record);
  return record;
}

function authorizeMemoryWrite({ capabilityPath, actor, memoryDir, resource, operation = "memory:write" }) {
  const token = loadCapabilityToken(capabilityPath);
  const effectiveActor = actor || token?.actor || null;
  const authorizer = createCapabilityAuthorizer();
  const decision = authorizer.authorize({
    actor: effectiveActor,
    operation,
    resource,
    token,
    invocation: { resource, path: resource, resourceId: resource },
  });
  appendAudit(memoryDir, {
    actor: effectiveActor,
    capability_token: token?.token_id || null,
    operation,
    resource,
    allowed: decision.allowed,
    code: decision.code,
    reason: decision.reason,
  });
  if (!decision.allowed) {
    throw new Error(`memory write denied: ${decision.reason}`);
  }
  return { token, actor: effectiveActor, decision };
}

export function invalidateMemoryEntry({ entryId, memoryDir = ".cortex/memory", reason = "invalidated by reviewer", invalidatedBy = "human:cli", capabilityPath, actor } = {}) {
  const authorization = authorizeMemoryWrite({ capabilityPath, actor, memoryDir, resource: `memory:${entryId}` });
  const effectiveReviewer = actor || invalidatedBy;
  const record = appendInvalidationEntry({ entryId, memoryDir, reason, invalidatedBy: effectiveReviewer });
  appendAudit(memoryDir, {
    actor: authorization.actor || effectiveReviewer,
    operation: "memory.invalidate",
    resource: `memory:${entryId}`,
    allowed: true,
    code: "memory_invalidated",
    reason,
  });
  return record;
}

function proposalDir(proposalsDir, proposalId) {
  return recordDirectory(proposalsDir, proposalId);
}

function loadProposalFiles(proposalsDir, proposalId) {
  const dir = proposalDir(proposalsDir, proposalId);
  return {
    dir,
    request: readJson(join(dir, "request.json")),
    approval: readJson(join(dir, "approval.json")),
    memoryUpdate: readJson(join(dir, "memory-update.proposed.json")),
    verification: existsSync(join(dir, "verification.json")) ? readJson(join(dir, "verification.json")) : null,
    verificationResult: existsSync(join(dir, "verification-result.json")) ? readJson(join(dir, "verification-result.json")) : null,
  };
}

function isApproved(approval) {
  return approval?.status === "approved" &&
    approval?.decision === "approved" &&
    approval?.memory_update_allowed === true;
}

function normalizeScope(scope) {
  if (Array.isArray(scope)) return scope.filter(Boolean).map(String);
  if (typeof scope === "string" && scope.length > 0) return [scope];
  return [];
}

function validateProposedEntry(entry, proposalId) {
  const scope = normalizeScope(entry.scope);
  if (scope.length === 0) {
    throw new Error(`memory entry ${entry.id || "(unknown)"} must include scope`);
  }
  if (entry.source_proposal && entry.source_proposal !== proposalId) {
    throw new Error(`memory entry ${entry.id || "(unknown)"} source_proposal does not match ${proposalId}`);
  }
  return {
    id: entry.id || `mem_${proposalId}_${Date.now()}`,
    type: entry.type || "proposal_outcome",
    claim: String(entry.claim || ""),
    scope,
    source_proposal: proposalId,
    human_decision: entry.human_decision || `approval_${proposalId}`,
    verification: entry.verification || null,
    confidence: entry.confidence || "medium",
    created_at: new Date().toISOString(),
    review_after: entry.review_after || null,
    invalidates_when: Array.isArray(entry.invalidates_when) ? entry.invalidates_when : [],
  };
}

export function acceptMemory({
  proposalId,
  proposalsDir = ".cortex/proposals",
  memoryDir = ".cortex/memory",
  capabilityPath,
  actor,
} = {}) {
  const files = loadProposalFiles(proposalsDir, proposalId);
  authorizeMemoryWrite({ capabilityPath, actor, memoryDir, resource: `proposal:${proposalId}` });
  if (!isApproved(files.approval)) {
    throw new Error(`proposal ${proposalId} is not explicitly approved`);
  }
  if (files.verification?.status !== "pass") {
    throw new Error(`proposal ${proposalId} verification must pass before memory acceptance`);
  }

  // Legacy approved records can still be inspected but cannot promote new knowledge without bound evidence.
  const binding = assertFreshEvidence(files.verificationResult, files.verification.plan || []);
  if (files.approval.scope_digest !== digest({ request: files.request, plan: files.verification.plan, memory: files.memoryUpdate })) throw Error("approved scope changed; create a new proposal");
  const entries = Array.isArray(files.memoryUpdate?.entries) ? files.memoryUpdate.entries : [];
  const accepted = entries.map(entry => validateProposedEntry({
    ...entry,
    human_decision: files.approval.decision_id || files.approval.approval_id || `approval_${proposalId}`,
    verification: entry.verification || files.verification?.plan || null,
  }, proposalId)).map(entry => ({ ...entry, evidence_subject: binding.subject.digest, evidence_head: binding.subject.head, evidence_trust: binding.trust }));

  mkdirSync(resolve(memoryDir), { recursive: true });
  const acceptedPath = join(resolve(memoryDir), ACCEPTED_FILE);
  const previous = new Map(readJsonl(acceptedPath).map(entry => [entry.id, entry]));
  for (const entry of accepted) {
    const prior = previous.get(entry.id);
    if (prior && (prior.claim !== entry.claim || prior.evidence_subject !== entry.evidence_subject)) throw Error(`memory entry ${entry.id} conflicts with accepted evidence`);
    if (!prior) appendJsonl(acceptedPath, entry);
    previous.set(entry.id, entry);
  }

  writeFileSync(join(files.dir, "memory-accepted.json"), JSON.stringify({
    proposal_id: proposalId,
    accepted_at: new Date().toISOString(),
    memory_file: acceptedPath,
    entry_count: accepted.length,
  }, null, 2));
  appendAudit(memoryDir, {
    actor: actor || null,
    operation: "memory.accept",
    resource: `proposal:${proposalId}`,
    allowed: true,
    code: "memory_accepted",
    reason: `accepted ${accepted.length} memory entr${accepted.length === 1 ? "y" : "ies"}`,
  });

  return {
    proposal_id: proposalId,
    accepted: true,
    entries: accepted,
    memory_file: acceptedPath,
  };
}

export function rejectMemory({
  proposalId,
  proposalsDir = ".cortex/proposals",
  memoryDir = ".cortex/memory",
  reason = "human rejected proposal",
  capabilityPath,
  actor,
} = {}) {
  const files = loadProposalFiles(proposalsDir, proposalId);
  authorizeMemoryWrite({ capabilityPath, actor, memoryDir, resource: `proposal:${proposalId}` });
  const record = {
    proposal_id: proposalId,
    rejected_at: new Date().toISOString(),
    decision: files.approval?.decision || "rejected",
    reason,
    source_request: files.request,
  };
  mkdirSync(resolve(memoryDir), { recursive: true });
  const rejectedPath = join(resolve(memoryDir), REJECTED_FILE);
  appendJsonl(rejectedPath, record);
  appendAudit(memoryDir, {
    actor: actor || null,
    operation: "memory.reject",
    resource: `proposal:${proposalId}`,
    allowed: true,
    code: "memory_rejected",
    reason,
  });
  return {
    proposal_id: proposalId,
    rejected: true,
    memory_file: rejectedPath,
  };
}

export function listMemory({ memoryDir = ".cortex/memory" } = {}) {
  const root = resolve(memoryDir);
  return {
    memory_dir: root,
    accepted: readJsonl(join(root, ACCEPTED_FILE)),
    rejected: readJsonl(join(root, REJECTED_FILE)),
    invalidated: readJsonl(join(root, INVALIDATED_FILE)),
    audit: readJsonl(join(root, AUDIT_FILE)),
  };
}

function scopeMatches(entryScope, files, symbols) {
  const values = new Set([
    ...files,
    ...symbols.map(symbol => symbol.id),
    ...symbols.map(symbol => symbol.name),
    ...symbols.map(symbol => symbol.file),
  ].filter(Boolean));

  return normalizeScope(entryScope).some(scope => values.has(scope));
}

function reviewState(entry, now = new Date()) {
  if (!entry.review_after) return "not_scheduled";
  const reviewAt = Date.parse(entry.review_after);
  if (!Number.isFinite(reviewAt)) return "invalid_review_after";
  return reviewAt <= now.getTime() ? "review_due" : "current";
}

export function reviewMemory({ memoryDir = ".cortex/memory", now = new Date() } = {}) {
  const root = resolve(memoryDir);
  const accepted = readJsonl(join(root, ACCEPTED_FILE));
  const invalidated = readJsonl(join(root, INVALIDATED_FILE));
  const stale = readStale(join(root, STALE_FILE));
  const invalidatedIds = new Set(invalidated.map(entry => entry.id));
  const staleIds = new Set(stale.map(entry => entry.id));
  const entries = accepted.map(entry => ({
    ...entry,
    review_state: invalidatedIds.has(entry.id) ? "invalidated" : staleIds.has(entry.id) ? "stale" : reviewState(entry, now),
    stale_reasons: stale.find(item => item.id === entry.id)?.reasons || [],
  }));
  const summary = entries.reduce((acc, entry) => {
    acc[entry.review_state] = (acc[entry.review_state] || 0) + 1;
    return acc;
  }, {});
  appendAudit(memoryDir, {
    actor: "agent:cortex-memory-review",
    operation: "memory.review",
    resource: `memory:${root}`,
    allowed: true,
    code: "memory_reviewed",
    reason: `reviewed ${entries.length} memory entr${entries.length === 1 ? "y" : "ies"}`,
  });
  return {
    memory_dir: root,
    entries,
    invalidated,
    stale,
    summary,
  };
}

function loadGraphScope(graphDir) {
  const root = resolve(graphDir);
  const read = file => existsSync(join(root, file)) ? readJson(join(root, file)) : null;
  const nodes = read("nodes.json") || [];
  const manifest = read("manifest.json") || {};
  const values = new Set();

  for (const node of nodes) {
    for (const value of [node.id, node.name, node.file, node.path, node.location?.file]) {
      if (value) values.add(String(value));
    }
  }

  return { values, manifest };
}

function scopesMissing(entry, graphValues) {
  const scope = normalizeScope(entry.scope);
  if (scope.length === 0) return false;
  return scope.every(item => !graphValues.has(item));
}

function conflictEntries(entry, allEntries) {
  return allEntries
    .filter(candidate => candidate.id !== entry.id)
    .filter(candidate => normalizeScope(candidate.scope).some(scope => normalizeScope(entry.scope).includes(scope)))
    .filter(candidate => Date.parse(candidate.created_at || 0) > Date.parse(entry.created_at || 0))
    .map(candidate => candidate.id);
}

export function refreshMemory({
  memoryDir = ".cortex/memory",
  graphDir = ".cortex/graph",
  now = new Date(),
} = {}) {
  const root = resolve(memoryDir);
  const accepted = readJsonl(join(root, ACCEPTED_FILE));
  const invalidatedIds = new Set(readInvalidated(join(root, INVALIDATED_FILE)));
  const { values: graphValues, manifest } = loadGraphScope(graphDir);
  const entries = [];

  for (const entry of accepted) {
    const reasons = [];
    if (invalidatedIds.has(entry.id)) reasons.push("memory entry has been invalidated");
    if (reviewState(entry, now) === "review_due") reasons.push("memory entry review date is due");
    if (scopesMissing(entry, graphValues)) reasons.push("all scoped graph symbols/files are missing");
    if (manifest.dirty === true) reasons.push("graph manifest is dirty");
    if (manifest.stale === true) reasons.push("graph manifest is stale");
    const conflicts = conflictEntries(entry, accepted);
    if (conflicts.length > 0) reasons.push(`newer memory entries share scope: ${conflicts.join(", ")}`);

    if (reasons.length > 0) {
      entries.push({
        id: entry.id,
        scope: normalizeScope(entry.scope),
        reasons,
        refreshed_at: new Date(now).toISOString(),
      });
    }
  }

  mkdirSync(root, { recursive: true });
  const result = {
    memory_dir: root,
    graph_dir: resolve(graphDir),
    refreshed_at: new Date(now).toISOString(),
    entries,
    summary: {
      accepted: accepted.length,
      stale: entries.length,
    },
  };
  writeFileSync(join(root, STALE_FILE), JSON.stringify(result, null, 2));
  appendAudit(memoryDir, {
    actor: "agent:cortex-memory-refresh",
    operation: "memory.refresh",
    resource: `memory:${root}`,
    allowed: true,
    code: "memory_refreshed",
    reason: `marked ${entries.length} stale memory entr${entries.length === 1 ? "y" : "ies"}`,
  });
  return result;
}

export function findScopedMemoryEntries({
  memoryDir,
  files = [],
  symbols = [],
  authorizer,
  token,
  actor,
  query = "",
  limit = 20,
} = {}) {
  if (!memoryDir) return { included: [], excluded: [] };

  const root = resolve(memoryDir);
  const entries = readJsonl(join(root, ACCEPTED_FILE));
  const invalidatedIds = new Set(readInvalidated(join(root, INVALIDATED_FILE)));
  const staleEntries = readStale(join(root, STALE_FILE));
  const staleIds = new Set(staleEntries.map(entry => entry.id));
  const included = [];
  const excluded = [];

  for (const entry of entries) {
    if (invalidatedIds.has(entry.id)) {
      excluded.push({
        id: entry.id,
        resource: `memory:${entry.id}`,
        code: "memory_invalidated",
        reason: "Memory entry has been invalidated",
      });
      continue;
    }

    if (staleIds.has(entry.id)) {
      excluded.push({
        id: entry.id,
        resource: `memory:${entry.id}`,
        code: "memory_stale",
        reason: (staleEntries.find(item => item.id === entry.id)?.reasons || ["Memory entry is stale"]).join("; "),
      });
      continue;
    }

    if (!scopeMatches(entry.scope, files, symbols)) continue;
    const resource = `memory:${entry.id}`;
    const scopes = normalizeScope(entry.scope);
    const decisions = scopes.map(path => authorizer.authorize({ actor, operation: "read", resource, token, invocation: { resource, resourceId: entry.id, path } }));
    const decision = decisions.find(item => !item.allowed) || authorizer.authorize({
      actor,
      operation: "read",
      resource,
      token,
      invocation: {
        resource,
        resourceId: entry.id,
        path: entry.scope?.[0],
      },
    });

    if (!decision.allowed) {
      excluded.push({
        id: entry.id,
        resource,
        code: decision.code,
        reason: decision.reason,
      });
      continue;
    }

    included.push({
      ...entry,
      review_state: reviewState(entry),
    });
  }

  const ranked = rankMemory(included, {query,limit});
  return { included: ranked, excluded, omitted_count: included.length-ranked.length };
}

export default {
  acceptMemory,
  rejectMemory,
  listMemory,
  reviewMemory,
  refreshMemory,
  findScopedMemoryEntries,
};
