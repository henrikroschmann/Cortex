import { buildIndexes } from "../../core/graph/build-indexes.js";
import { validateGraph } from "../../core/graph/validate-graph.js";
import { clampConfidence, EdgeTypeWeights, ImpactEdgeTypes, normalizeEdgeConfidence } from "../../core/graph/schema.js";

const DEFAULT_OPTIONS = {
  maxDepth: 4,
  minConfidence: 0.1,
  direction: "forward",
  strict: false,
  maxEdges: 20000,
};

function nodeFile(node) {
  return node?.file || node?.location?.file || null;
}

function nodeRole(node) {
  return node?.semantic?.role || "unknown";
}

function lifecycleWarnings(lifecycle = {}) {
  return Array.isArray(lifecycle.warnings) ? lifecycle.warnings : [];
}

function resultBase(symbol) {
  return {
    symbol,
    riskLevel: "low",
    riskReasons: [],
    confidence: 0,
    directImpact: [],
    indirectImpact: [],
    flows: [],
    summaries: {
      affectedEndpoints: [],
      emittedEvents: [],
      subscribers: [],
      dataEntities: [],
      externalCalls: [],
    },
    requiredContext: [],
    warnings: [],
    errors: [],
  };
}

function graphWithIndexes(graph) {
  return {
    ...graph,
    indexes: buildIndexes(graph.nodes || [], graph.edges || [], {
      dirtyNodes: graph.lifecycle?.dirtyNodes || graph.manifest?.dirtyNodes || [],
    }),
  };
}

function isFatalValidationError(error = {}) {
  const code = String(error.code || "");

  // Fail fast only for structural corruption that makes traversal unreliable.
  return [
    "invalid-nodes",
    "invalid-edges",
    "missing-node-id",
    "duplicate-node-id",
    "circular-contains",
  ].includes(code);
}

function edgesFor(graph, nodeId, direction) {
  const outgoing = graph.indexes.outgoingByNode[nodeId] || [];
  const incoming = graph.indexes.incomingByNode[nodeId] || [];

  if (direction === "forward") return outgoing.map(edge => ({ edge, nextNodeId: edge.to, traversal: "forward" }));
  if (direction === "reverse") return incoming.map(edge => ({ edge, nextNodeId: edge.from, traversal: "reverse" }));

  return [
    ...outgoing.map(edge => ({ edge, nextNodeId: edge.to, traversal: "forward" })),
    ...incoming.map(edge => ({ edge, nextNodeId: edge.from, traversal: "reverse" })),
  ];
}

function pathHasNode(path, nodeId) {
  return path.some(item => item.from === nodeId || item.to === nodeId);
}

function pathHasFlag(path, flagName) {
  return path.some(item => item.flags?.[flagName]);
}

function aggregateConfidence(impacts, penalty) {
  if (impacts.length === 0) return 0;
  const average = impacts.reduce((sum, item) => sum + item.confidence, 0) / impacts.length;
  return clampConfidence(average - penalty, 0);
}

function buildFlows(impacts) {
  return impacts.map(impact => ({
    nodeId: impact.nodeId,
    depth: impact.depth,
    confidence: impact.confidence,
    async: pathHasFlag(impact.path, "async"),
    crossBoundary: pathHasFlag(impact.path, "crossBoundary"),
    path: impact.path.map(pathItem => ({
      ...pathItem,
      evidence: pathItem.evidence || [],
    })),
  }));
}

function uniqueById(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (!item?.nodeId || seen.has(item.nodeId)) continue;
    seen.add(item.nodeId);
    result.push(item);
  }
  return result;
}

function summarizeNode(node, impact) {
  return {
    nodeId: node.id,
    name: node.name || node.id,
    file: nodeFile(node),
    role: nodeRole(node),
    depth: impact.depth,
    confidence: impact.confidence,
  };
}

function buildSummaries(graph, impacts) {
  const endpoints = [];
  const events = [];
  const subscribers = [];
  const dataEntities = [];
  const externalCalls = [];

  for (const impact of impacts) {
    const node = graph.indexes.nodesById[impact.nodeId];
    if (!node) continue;

    if (node.type === "api-endpoint" || nodeRole(node) === "api-endpoint") endpoints.push(summarizeNode(node, impact));
    if (node.type === "event" || nodeRole(node) === "event") events.push(summarizeNode(node, impact));
    if (nodeRole(node) === "event-subscriber") subscribers.push(summarizeNode(node, impact));
    if (node.type === "data-entity" || nodeRole(node) === "data-entity") dataEntities.push(summarizeNode(node, impact));
    if (
      node.type === "external-dependency"
      || impact.path.some(pathItem => pathItem.type === "http-calls" || pathItem.type === "depends-on-external")
    ) {
      externalCalls.push(summarizeNode(node, impact));
    }
  }

  return {
    affectedEndpoints: uniqueById(endpoints),
    emittedEvents: uniqueById(events),
    subscribers: uniqueById(subscribers),
    dataEntities: uniqueById(dataEntities),
    externalCalls: uniqueById(externalCalls),
  };
}

function directImpacts(impacts) {
  return impacts
    .filter(item => item.depth === 1)
    .map(({ nodeId, via, confidence, path }) => ({ nodeId, via, confidence, path }));
}

function indirectImpacts(impacts) {
  return impacts
    .filter(item => item.depth > 1)
    .map(({ nodeId, via, confidence, depth, path }) => ({ nodeId, via, confidence, depth, path }));
}

function upsertContext(context, entry) {
  const existing = context.get(entry.nodeId || entry.type);
  if (!existing || entry.priority > existing.priority || entry.tier < existing.tier) {
    context.set(entry.nodeId || entry.type, entry);
  }
}

function buildRequiredContext(graph, startNode, impacts) {
  const context = new Map();

  upsertContext(context, {
    type: "summary",
    tier: 1,
    priority: 1,
    required: true,
    reason: "orient agent",
  });

  upsertContext(context, {
    nodeId: startNode.id,
    file: nodeFile(startNode),
    role: nodeRole(startNode),
    tier: 2,
    priority: 1,
    required: true,
    reason: "start symbol",
  });

  for (const impact of impacts) {
    const node = graph.indexes.nodesById[impact.nodeId];
    const strong = impact.confidence >= 0.5;
    const asyncPath = pathHasFlag(impact.path, "async");
    const crossBoundary = pathHasFlag(impact.path, "crossBoundary");
    const tier = impact.depth <= 2 || asyncPath ? 3 : 4;
    const required = strong || asyncPath || crossBoundary;
    const priority = clampConfidence(impact.confidence + (asyncPath ? 0.15 : 0) + (crossBoundary ? 0.1 : 0));

    upsertContext(context, {
      nodeId: impact.nodeId,
      file: nodeFile(node),
      role: nodeRole(node),
      tier: required ? tier : 4,
      priority,
      required,
      reason: impact.depth === 1 ? "direct impact" : (asyncPath ? "async downstream impact" : "indirect impact"),
    });
  }

  return [...context.values()].sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    return Number(b.priority || 0) - Number(a.priority || 0);
  });
}

function classifyRisk(graph, startNode, impacts) {
  const reasons = [];
  const startRole = nodeRole(startNode);

  if (["command-handler", "event-publisher", "api-endpoint"].includes(startRole)) {
    reasons.push(`Start symbol role is ${startRole}`);
  }

  const asyncImpacts = impacts.filter(item => pathHasFlag(item.path, "async"));
  if (asyncImpacts.length > 0) reasons.push("Impact crosses async boundary");

  const crossBoundary = impacts.filter(item => pathHasFlag(item.path, "crossBoundary"));
  if (crossBoundary.length > 0) reasons.push("Impact crosses service or module boundary");

  const writes = impacts.filter(item => item.path.some(pathItem => pathItem.type === "writes"));
  if (writes.length > 0) reasons.push("Impact includes writes to shared data");

  const subscribers = impacts.filter(item => {
    const node = graph.indexes.nodesById[item.nodeId];
    return nodeRole(node) === "event-subscriber" || item.path.some(pathItem => pathItem.type === "subscribes");
  });
  if (subscribers.length > 0) reasons.push(`Published flow reaches ${subscribers.length} subscriber impact path(s)`);

  if (asyncImpacts.length || writes.length || subscribers.length) {
    return { riskLevel: "high", riskReasons: reasons };
  }
  if (impacts.length > 2 || impacts.some(item => item.confidence >= 0.5 && item.confidence < 0.75)) {
    return { riskLevel: "medium", riskReasons: reasons.length ? reasons : ["Multiple or medium-confidence impact paths found"] };
  }
  return { riskLevel: "low", riskReasons: reasons };
}

function strictLifecycleErrors(graph, startNodeId) {
  const lifecycle = graph.lifecycle || {};
  const dirtyNodes = new Set(lifecycle.dirtyNodes || []);
  const errors = [];

  if (lifecycle.stale) errors.push("stale graph");
  if (lifecycle.dirty || dirtyNodes.has(startNodeId)) errors.push("dirty graph");

  return errors;
}

export function traceImpact(inputGraph, startNodeId, options = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  if (!Number.isInteger(opts.maxDepth) || opts.maxDepth < 1 || opts.maxDepth > 8 ||
      !Number.isInteger(opts.maxEdges) || opts.maxEdges < 1 || opts.maxEdges > 100000 ||
      !["forward","reverse","both"].includes(opts.direction) || !Number.isFinite(opts.minConfidence) || opts.minConfidence < 0 || opts.minConfidence > 1) throw Error("Invalid impact traversal limits");
  const result = resultBase(startNodeId);
  const graph = graphWithIndexes(inputGraph || {});
  const validation = validateGraph(graph);
  const pendingWarnings = [];

  if (!validation.valid) {
    const fatalErrors = validation.errors.filter(isFatalValidationError);
    const nonFatalErrors = validation.errors.filter(error => !isFatalValidationError(error));

    if (fatalErrors.length > 0) {
      result.errors.push("invalid graph", ...fatalErrors.map(error => error.message || String(error)));
      return result;
    }

    if (nonFatalErrors.length > 0) {
      pendingWarnings.push(
        "Graph has non-fatal validation issues; impact tracing continues with best-effort edges."
      );
      pendingWarnings.push(...nonFatalErrors.map(error => error.message || String(error)));
    }
  }

  pendingWarnings.push(...(validation.warnings || []).map(warning => warning.message || String(warning)));
  pendingWarnings.push(...lifecycleWarnings(graph.lifecycle));
  if (pendingWarnings.length > 0) {
    result.warnings = result.warnings.concat(pendingWarnings);
  }

  if (!graph.nodes?.length) {
    result.warnings.push("Graph is empty.");
    return result;
  }

  const startNode = graph.indexes.nodesById[startNodeId];
  if (!startNode) {
    result.errors.push("symbol not found");
    return result;
  }

  if (opts.strict) {
    const strictErrors = strictLifecycleErrors(graph, startNodeId);
    if (strictErrors.length) {
      result.errors.push(...strictErrors);
      return result;
    }
  }

  if (!graph.edges?.length) {
    result.warnings.push("No impact edges found. Graph may be incomplete.");
    result.confidence = clampConfidence(0.1 - (graph.lifecycle?.confidencePenalty || 0), 0);
    result.requiredContext = buildRequiredContext(graph, startNode, []);
    return result;
  }

  const bestImpacts = new Map();
  let examinedEdges = 0, traversalTruncated = false;
  const queue = [{
    nodeId: startNodeId,
    depth: 0,
    confidence: 1,
    path: [],
  }];
  const bestByNodeDepth = new Map();
  const dirtyNodes = new Set(graph.lifecycle?.dirtyNodes || []);

  traversal: for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    if (current.depth && (bestByNodeDepth.get(`${current.nodeId}:${current.depth}`) || 0) > current.confidence) continue;
    if (current.depth >= opts.maxDepth) continue;

    for (const { edge, nextNodeId, traversal } of edgesFor(graph, current.nodeId, opts.direction)) {
      if (examinedEdges >= opts.maxEdges) { traversalTruncated = true; break traversal; }
      examinedEdges++;
      if (!ImpactEdgeTypes.has(edge.type)) continue;
      if (!graph.indexes.nodesById[nextNodeId]) continue;
      if (nextNodeId === startNodeId || pathHasNode(current.path, nextNodeId)) continue;

      const edgeConfidence = normalizeEdgeConfidence(edge);
      const edgeTypeWeight = EdgeTypeWeights[edge.type] ?? 0.5;
      const confidence = clampConfidence(current.confidence * edgeConfidence * edgeTypeWeight);
      if (confidence < opts.minConfidence) continue;

      const pathItem = {
        edgeId: edge.id,
        type: edge.type,
        from: edge.from,
        to: edge.to,
        traversal,
        confidence,
        flags: edge.flags || {},
        evidence: (edge.evidence || []).map(item => ({
          type: item.type || "unknown",
          file: item.file || null,
          line: item.line ?? null,
          extractor: item.extractor || null,
          reason: item.reason || "",
          weight: item.weight ?? null,
          ref: item.ref || null,
        })),
      };
      const path = [...current.path, pathItem];
      const depth = current.depth + 1;
      const via = edge.type;

      const previous = bestImpacts.get(nextNodeId);
      if (!previous || depth < previous.depth || (depth === previous.depth && confidence > previous.confidence)) {
        bestImpacts.set(nextNodeId, { nodeId: nextNodeId, depth, via, confidence, path });
      }

      const key = `${nextNodeId}:${depth}`;
      if ((bestByNodeDepth.get(key) || 0) >= confidence) continue;
      bestByNodeDepth.set(key, confidence);
      queue.push({ nodeId: nextNodeId, depth, confidence, path });
    }
  }

  const impacts = [...bestImpacts.values()].sort((a,b)=>a.depth-b.depth || b.confidence-a.confidence || a.nodeId.localeCompare(b.nodeId));
  result.traversal = {examinedEdges,maxEdges:opts.maxEdges,maxDepth:opts.maxDepth,truncated:traversalTruncated};
  if(traversalTruncated) result.warnings.push("Edge examination limit reached; impact result is partial.");
  if (impacts.length === 0) {
    result.warnings.push("No impact edges found. Graph may be incomplete.");
  }

  const dirtyImpacts = impacts.filter(item => dirtyNodes.has(item.nodeId));
  if (dirtyImpacts.length > 0) {
    result.warnings.push(`${dirtyImpacts.length} impact path(s) include dirty graph nodes.`);
    if (opts.strict) {
      result.errors.push("dirty graph");
      return result;
    }
  }

  const weak = impacts.filter(item => item.confidence < 0.5);
  if (weak.length > 0) {
    result.warnings.push(`${weak.length} impact path(s) have weak confidence.`);
  }

  const penalty = graph.lifecycle?.confidencePenalty || 0;
  result.confidence = aggregateConfidence(impacts, penalty);
  result.directImpact = directImpacts(impacts);
  result.indirectImpact = indirectImpacts(impacts);
  result.flows = buildFlows(impacts);
  result.summaries = buildSummaries(graph, impacts);
  result.requiredContext = buildRequiredContext(graph, startNode, impacts);

  const risk = classifyRisk(graph, startNode, impacts);
  result.riskLevel = risk.riskLevel;
  result.riskReasons = risk.riskReasons;

  return result;
}

export default {
  traceImpact,
};
