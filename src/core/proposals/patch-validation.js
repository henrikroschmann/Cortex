import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { createCapabilityAuthorizer, loadCapabilityToken } from "../capabilities/authorizer.js";
import { readProposal } from "./proposal.js";

function readText(path) {
  return readFileSync(path, "utf8");
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2));
}

function normalizeDiffPath(path) {
  return String(path || "")
    .replaceAll("\\", "/")
    .replace(/^a\//, "")
    .replace(/^b\//, "");
}

function parseTouchedFiles(diffText) {
  const files = new Set();
  for (const line of diffText.split(/\r?\n/)) {
    const match = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
    if (match) {
      files.add(normalizeDiffPath(match[1]));
      files.add(normalizeDiffPath(match[2]));
      continue;
    }
    const header = line.match(/^(?:---|\+\+\+) (.+)$/);
    if (header && header[1] !== "/dev/null") {
      files.add(normalizeDiffPath(header[1]));
    }
  }
  return [...files].filter(Boolean).sort();
}

function deletedFiles(diffText) {
  const deleted = [];
  let current = null;
  for (const line of diffText.split(/\r?\n/)) {
    const match = line.match(/^diff --git a\/(.+?) b\/(.+)$/);
    if (match) current = normalizeDiffPath(match[1]);
    if (current && /^deleted file mode /.test(line)) deleted.push(current);
  }
  return deleted;
}

function changedPackageFiles(files) {
  return files.filter(file => /(^|\/)(package(-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|.*\.csproj|.*\.sln)$/i.test(file));
}

function migrationFiles(files) {
  return files.filter(file => /migration|schema|dbcontext|database|sql/i.test(file));
}

function docsFiles(files) {
  return files.filter(file => /^docs\//i.test(file) || /\.(md|mdx)$/i.test(file));
}

function safePath(file) {
  const normalized = normalize(file).replaceAll("\\", "/");
  return normalized === "." || (!normalized.startsWith("../") && !normalized.includes("/../") && !normalize(file).startsWith("/"));
}

function proposalScope(proposal) {
  const scopes = new Set();
  for (const entry of proposal.memory_update?.entries || []) {
    for (const scope of entry.scope || []) scopes.add(String(scope));
  }
  for (const item of proposal.evidence?.trace_impact?.requiredContext || []) {
    if (item.file) scopes.add(String(item.file));
    if (item.nodeId) scopes.add(String(item.nodeId));
  }
  return [...scopes];
}

function inScope(file, scope) {
  if (scope.length === 0) return true;
  return scope.some(item => item === file || item === `file:${file}` || item.endsWith(`:${file}`));
}

function authDecision(file, capabilityPath, actor) {
  const token = loadCapabilityToken(capabilityPath);
  const effectiveActor = actor || token?.actor || null;
  const authorizer = createCapabilityAuthorizer();
  return authorizer.authorize({
    actor: effectiveActor,
    operation: "propose_patch",
    resource: `file:${file}`,
    token,
    invocation: { path: file, file, resource: `file:${file}` },
  });
}

function finding(code, severity, file, message) {
  return { code, severity, file: file || null, message };
}

export function validatePatch({
  proposalsDir = ".cortex/proposals",
  proposalId,
  diff,
  capabilityPath,
  actor,
  out,
} = {}) {
  if (!proposalId) throw new Error("proposal id is required");
  if (!diff) throw new Error("diff path is required");
  if (!existsSync(diff)) throw new Error(`diff not found: ${diff}`);

  const proposal = readProposal({ proposalsDir, proposalId });
  const diffText = readText(diff);
  const files = parseTouchedFiles(diffText);
  const scope = proposalScope(proposal);
  const findings = [];

  for (const file of files) {
    if (!safePath(file)) findings.push(finding("path_escape", "block", file, "Patch path escapes the repository."));
    if (!inScope(file, scope)) findings.push(finding("outside_proposal_scope", "block", file, "Patch touches a file outside the proposal scope."));
    if (capabilityPath) {
      const decision = authDecision(file, capabilityPath, actor);
      if (!decision.allowed) findings.push(finding(decision.code, "block", file, decision.reason));
    }
  }

  for (const file of deletedFiles(diffText)) {
    if (/(^|\/)(test|tests|__tests__)\/|(\.test|\.spec)\./i.test(file)) {
      findings.push(finding("test_deletion", "block", file, "Patch deletes a test file."));
    }
  }

  for (const file of changedPackageFiles(files)) {
    findings.push(finding("dependency_change_requires_review", "review_required", file, "Package/project dependency changes require explicit review."));
  }

  const migrations = migrationFiles(files);
  for (const file of migrations) {
    findings.push(finding("migration_requires_review", "review_required", file, "Migration/schema/data access changes require explicit review."));
  }

  if (migrations.length > 0 && docsFiles(files).length === 0) {
    findings.push(finding("docs_required", "review_required", null, "Migration/schema changes should include documentation or ADR/NFR review."));
  }

  const blocked = findings.filter(item => item.severity === "block");
  const reviewRequired = findings.filter(item => item.severity === "review_required");
  const result = {
    proposal_id: proposalId,
    diff: resolve(diff),
    validated_at: new Date().toISOString(),
    status: blocked.length > 0 ? "blocked" : reviewRequired.length > 0 ? "review_required" : "pass",
    touched_files: files,
    proposal_scope: scope,
    findings,
    summary: {
      touched_files: files.length,
      blocked: blocked.length,
      review_required: reviewRequired.length,
    },
  };

  const outputPath = out || join(proposal.proposal_dir, "patch-validation.json");
  writeJson(outputPath, result);
  return result;
}

export default {
  validatePatch,
};
