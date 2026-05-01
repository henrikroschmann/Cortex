import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ACCEPTED_FILE = "accepted-memory.jsonl";
const REJECTED_FILE = "rejected-proposals.jsonl";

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

function proposalDir(proposalsDir, proposalId) {
  return resolve(proposalsDir, proposalId);
}

function loadProposalFiles(proposalsDir, proposalId) {
  const dir = proposalDir(proposalsDir, proposalId);
  return {
    dir,
    request: readJson(join(dir, "request.json")),
    approval: readJson(join(dir, "approval.json")),
    memoryUpdate: readJson(join(dir, "memory-update.proposed.json")),
    verification: existsSync(join(dir, "verification.json")) ? readJson(join(dir, "verification.json")) : null,
  };
}

function isApproved(approval) {
  return approval?.status === "approved" || approval?.decision === "approved";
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
} = {}) {
  const files = loadProposalFiles(proposalsDir, proposalId);
  if (!isApproved(files.approval)) {
    throw new Error(`proposal ${proposalId} is not explicitly approved`);
  }

  const entries = Array.isArray(files.memoryUpdate?.entries) ? files.memoryUpdate.entries : [];
  const accepted = entries.map(entry => validateProposedEntry({
    ...entry,
    human_decision: files.approval.decision_id || files.approval.approval_id || `approval_${proposalId}`,
    verification: entry.verification || files.verification?.plan || null,
  }, proposalId));

  mkdirSync(resolve(memoryDir), { recursive: true });
  const acceptedPath = join(resolve(memoryDir), ACCEPTED_FILE);
  for (const entry of accepted) {
    appendJsonl(acceptedPath, entry);
  }

  writeFileSync(join(files.dir, "memory-accepted.json"), JSON.stringify({
    proposal_id: proposalId,
    accepted_at: new Date().toISOString(),
    memory_file: acceptedPath,
    entry_count: accepted.length,
  }, null, 2));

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
} = {}) {
  const files = loadProposalFiles(proposalsDir, proposalId);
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

export function findScopedMemoryEntries({
  memoryDir,
  files = [],
  symbols = [],
  authorizer,
  token,
  actor,
} = {}) {
  if (!memoryDir) return { included: [], excluded: [] };

  const entries = readJsonl(join(resolve(memoryDir), ACCEPTED_FILE));
  const included = [];
  const excluded = [];

  for (const entry of entries) {
    if (!scopeMatches(entry.scope, files, symbols)) continue;
    const resource = `memory:${entry.id}`;
    const decision = authorizer.authorize({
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

  return { included, excluded };
}

export default {
  acceptMemory,
  rejectMemory,
  listMemory,
  findScopedMemoryEntries,
};
