import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createCapabilityAuthorizer, loadCapabilityToken } from "../capabilities/authorizer.js";
import { findScopedMemoryEntries } from "../memory/approved-memory.js";
import { readGraphDir } from "../graph/read-graph-dir.js";
import { selectTier } from "./task-routing.js";

function nodeFile(node) {
  return node?.file || node?.path || node?.location?.file || null;
}

function nodeResourceCandidates(node) {
  const file = nodeFile(node);
  const candidates = [node.id];
  if (node.type) candidates.push(`${node.type}:${file || node.name || node.id}`);
  if (node.type) candidates.push(`res:${node.type}:${file || node.name || node.id}`);
  if (file) {
    candidates.push(file);
    candidates.push(`file:${file}`);
    candidates.push(`res:file:${file}`);
  }
  if (node.name) {
    candidates.push(node.name);
    candidates.push(`symbol:${node.name}`);
    candidates.push(`res:symbol:${node.name}`);
  }
  return [...new Set(candidates.filter(Boolean))];
}

function authorizeNode({ authorizer, actor, token, node }) {
  const candidates = nodeResourceCandidates(node);
  let finalDecision = { allowed: false, reason: "resource outside capability" };

  for (const resource of candidates) {
    const decision = authorizer.authorize({
      actor,
      operation: "read",
      resource,
      token,
      invocation: {
        nodeId: node.id,
        file: nodeFile(node),
        path: nodeFile(node),
        resource,
      },
    });
    if (decision.allowed) return { ...decision, resource };
    finalDecision = decision;
  }

  return { ...finalDecision, resource: candidates[0] || node.id };
}

function excludedBucket(reason) {
  if (reason === "resource denied by policy") return "denied_by_policy";
  if (reason === "resource outside capability" || reason.includes("capability token")) return "outside_capability";
  return "irrelevant";
}

function edgeAllowed(edge, allowedNodeIds) {
  return allowedNodeIds.has(edge.from) && allowedNodeIds.has(edge.to);
}

function artifactRefs(graphDir) {
  const root = resolve(graphDir, "..");
  return [
    "manifest.json",
    "repo_architecture.md",
    "repo_facts.json",
    "repo_entrypoints.json",
    "repo_relations.json",
    "repo_index.json",
    "repo_signatures_all.json",
    "graph/nodes.json",
    "graph/edges.json",
    "graph/indexes.json",
    "graph/manifest.json",
  ].map(path => ({ path: `${root}/${path}`, access: "available_if_authorized" }));
}

function writeAuditLog(auditPath, entries) {
  if (!auditPath) return;
  mkdirSync(dirname(auditPath), { recursive: true });
  for (const entry of entries) {
    appendFileSync(auditPath, `${JSON.stringify(entry)}\n`);
  }
}

export function buildContextPack({
  task,
  graphDir = ".cortex/graph",
  capabilityPath,
  out,
  actor,
  auditLog,
  memoryDir,
  clock = Date,
} = {}) {
  const graph = readGraphDir(graphDir);
  const token = loadCapabilityToken(capabilityPath);
  const effectiveActor = actor || token?.actor || "agent:cortex-planner";
  const authorizer = createCapabilityAuthorizer({ clock });
  const audit = [];
  const includedNodes = [];
  const contextPackId = `ctx_${new Date(clock.now ? clock.now() : Date.now()).toISOString().replace(/[-:.]/g, "").slice(0, 15)}`;
  const excluded = {
    denied_by_policy: [],
    outside_capability: [],
    irrelevant: [],
  };

  for (const node of graph.nodes || []) {
    const decision = authorizeNode({ authorizer, actor: effectiveActor, token, node });
    const auditEntry = {
      timestamp: new Date(clock.now ? clock.now() : Date.now()).toISOString(),
      actor: effectiveActor,
      operation: "read",
      resource: decision.resource,
      node_id: node.id,
      allowed: decision.allowed,
      code: decision.code,
      reason: decision.reason,
      context_pack_id: contextPackId,
    };
    audit.push(auditEntry);

    if (decision.allowed) {
      includedNodes.push(node);
    } else {
      excluded[excludedBucket(decision.reason)].push({
        resource: decision.resource,
        node_id: node.id,
        code: decision.code,
        reason: decision.reason,
      });
    }
  }

  const allowedNodeIds = new Set(includedNodes.map(node => node.id));
  const includedEdges = (graph.edges || []).filter(edge => edgeAllowed(edge, allowedNodeIds));
  const files = [...new Set(includedNodes.map(nodeFile).filter(Boolean))].sort();
  const symbols = includedNodes.filter(node => node.type === "symbol").map(node => ({
    id: node.id,
    name: node.name || node.id,
    file: nodeFile(node),
    role: node.semantic?.role || "unknown",
  }));
  const memory = findScopedMemoryEntries({
    memoryDir,
    files,
    symbols,
    authorizer,
    token,
    actor: effectiveActor,
  });
  const memoryWarnings = memory.excluded
    .filter(item => item.code === "memory_stale")
    .map(item => ({ id: item.id, reason: item.reason }));

  const pack = {
    context_pack_id: contextPackId,
    task: String(task || ""),
    actor: effectiveActor,
    capability_token: token?.token_id || null,
    tier: selectTier(task),
    included: {
      files,
      symbols,
      graph_nodes: includedNodes.map(node => node.id),
      graph_edges: includedEdges.map(edge => edge.id),
      artifacts: artifactRefs(graphDir),
      tests: files.filter(file => /(^|[./\\])test|spec/i.test(file)),
      rules: [],
      memory: memory.included,
      memory_warnings: memoryWarnings,
    },
    excluded: {
      ...excluded,
      memory: memory.excluded,
    },
    audit,
  };

  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(resolve(out), JSON.stringify(pack, null, 2));
  }

  const auditPath = auditLog || (out ? resolve(dirname(resolve(out)), "authorization-audit.jsonl") : null);
  writeAuditLog(auditPath, audit);

  return pack;
}

export default {
  buildContextPack,
};
