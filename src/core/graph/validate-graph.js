import { buildIndexes } from "./build-indexes.js";
import { EdgeTypes, NodeTypes, normalizeEdgeConfidence } from "./schema.js";

function fileForNode(node) {
  return node.file || node.location?.file || null;
}

function hasLocationRange(node) {
  return Boolean(node.range || node.location?.start || node.location?.end || node.location?.startLine || node.location?.endLine);
}

function push(errorList, code, message, metadata = {}) {
  errorList.push({ code, message, ...metadata });
}

function validateEvidenceShape(edge, errors, warnings) {
  if (!Array.isArray(edge.evidence) || edge.evidence.length === 0) {
    push(warnings, "missing-edge-evidence", "edge evidence should be a non-empty array", { edgeId: edge.id });
    return;
  }

  for (const [index, item] of edge.evidence.entries()) {
    if (!item?.type) push(errors, "evidence-missing-type", "evidence item is missing type", { edgeId: edge.id, index });
    if (!item?.file && !item?.ref) push(errors, "evidence-missing-location", "evidence item must include file or ref", { edgeId: edge.id, index });
    if (!item?.reason) push(errors, "evidence-missing-reason", "evidence item is missing reason", { edgeId: edge.id, index });
    if (Number(edge.confidence) >= 0.8 && ["naming", "text", "import"].includes(item?.type)) {
      push(warnings, "heuristic-high-confidence", "high-confidence edge is backed only by heuristic evidence", { edgeId: edge.id, index, type: item.type });
    }
  }
}

function detectContainsCycles(edges) {
  const adjacency = new Map();
  for (const edge of edges.filter(item => item.type === EdgeTypes.CONTAINS)) {
    if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
    adjacency.get(edge.from).push(edge.to);
  }

  const visiting = new Set();
  const visited = new Set();

  function visit(nodeId) {
    if (visiting.has(nodeId)) return true;
    if (visited.has(nodeId)) return false;

    visiting.add(nodeId);
    for (const next of adjacency.get(nodeId) || []) {
      if (visit(next)) return true;
    }
    visiting.delete(nodeId);
    visited.add(nodeId);
    return false;
  }

  for (const nodeId of adjacency.keys()) {
    if (visit(nodeId)) return true;
  }
  return false;
}

function edgeIdsByNode(indexBucket = {}) {
  return Object.fromEntries(
    Object.entries(indexBucket).map(([key, edges]) => [
      key,
      (edges || []).map(edge => edge.id).sort(),
    ])
  );
}

function arrayMapEquals(left, right) {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  if (leftKeys.join("|") !== rightKeys.join("|")) return false;

  return leftKeys.every(key => (left[key] || []).join("|") === (right[key] || []).join("|"));
}

export function validateGraph(graph = {}) {
  const errors = [];
  const warnings = [];
  const nodes = Array.isArray(graph.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph.edges) ? graph.edges : [];

  if (!Array.isArray(graph.nodes)) {
    push(errors, "invalid-nodes", "graph.nodes must be an array");
  }
  if (!Array.isArray(graph.edges)) {
    push(errors, "invalid-edges", "graph.edges must be an array");
  }

  const nodeIds = new Set();
  const duplicateNodeIds = new Set();
  for (const node of nodes) {
    if (!node?.id) {
      push(errors, "missing-node-id", "node is missing id");
      continue;
    }
    if (nodeIds.has(node.id)) duplicateNodeIds.add(node.id);
    nodeIds.add(node.id);

    if (node.type === NodeTypes.EVENT && hasLocationRange(node)) {
      push(errors, "event-has-location", "event nodes must not have location ranges", { nodeId: node.id });
    }
  }
  for (const nodeId of duplicateNodeIds) {
    push(errors, "duplicate-node-id", "duplicate node id", { nodeId });
  }

  const edgeIds = new Set();
  const duplicateEdgeIds = new Set();
  const symbolContainsCount = new Map();
  for (const edge of edges) {
    if (!edge?.id) {
      push(errors, "missing-edge-id", "edge is missing id");
      continue;
    }
    if (edgeIds.has(edge.id)) duplicateEdgeIds.add(edge.id);
    edgeIds.add(edge.id);

    if (!nodeIds.has(edge.from)) {
      push(errors, "missing-edge-from", "edge.from does not reference an existing node", { edgeId: edge.id, from: edge.from });
    }
    if (!nodeIds.has(edge.to)) {
      push(errors, "missing-edge-to", "edge.to does not reference an existing node", { edgeId: edge.id, to: edge.to });
    }

    const confidence = normalizeEdgeConfidence(edge);
    if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
      push(errors, "invalid-edge-confidence", "edge confidence must be between 0 and 1", { edgeId: edge.id });
    }

    if (edge.type === EdgeTypes.CONTAINS) {
      symbolContainsCount.set(edge.to, (symbolContainsCount.get(edge.to) || 0) + 1);
    }

    validateEvidenceShape(edge, errors, warnings);
  }
  for (const edgeId of duplicateEdgeIds) {
    push(errors, "duplicate-edge-id", "duplicate edge id", { edgeId });
  }

  if (detectContainsCycles(edges)) {
    push(errors, "circular-contains", "contains edges must not form cycles");
  }

  for (const node of nodes) {
    if (node.type !== NodeTypes.SYMBOL) continue;
    if (!fileForNode(node)) {
      push(errors, "symbol-missing-file", "symbol nodes must belong to exactly one file", { nodeId: node.id });
    }
    const containsCount = symbolContainsCount.get(node.id) || 0;
    if (containsCount !== 1) {
      push(errors, "symbol-file-ownership", "symbol nodes must have exactly one incoming contains edge", { nodeId: node.id, containsCount });
    }
  }

  if (graph.indexes) {
    const expected = buildIndexes(nodes, edges, { dirtyNodes: graph.indexes.dirtyNodes || [] });
    const expectedNodeIds = Object.keys(expected.nodesById).sort();
    const actualNodeIds = Object.keys(graph.indexes.nodesById || {}).sort();
    if (expectedNodeIds.join("|") !== actualNodeIds.join("|")) {
      push(errors, "stale-index-nodes", "indexes.nodesById does not match graph nodes");
    }

    if (!arrayMapEquals(edgeIdsByNode(expected.outgoingByNode), edgeIdsByNode(graph.indexes.outgoingByNode))) {
      push(errors, "stale-index-outgoing", "indexes.outgoingByNode does not match graph edges");
    }
    if (!arrayMapEquals(edgeIdsByNode(expected.incomingByNode), edgeIdsByNode(graph.indexes.incomingByNode))) {
      push(errors, "stale-index-incoming", "indexes.incomingByNode does not match graph edges");
    }
  } else {
    warnings.push({ code: "missing-indexes", message: "graph indexes are missing" });
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

