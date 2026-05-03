import test from "node:test";
import assert from "node:assert/strict";
import { buildIndexes } from "../../../src/core/graph/build-indexes.js";
import { traceImpact } from "../../../src/tools/trace-impact/index.js";

function makeGraph(extraNodes = [], extraEdges = [], lifecycle = {}) {
  const nodes = [
    { id: "file:a.js", type: "file", file: "a.js" },
    { id: "file:b.js", type: "file", file: "b.js" },
    { id: "symbol:a", type: "symbol", name: "a", file: "a.js", semantic: { role: "service", confidence: 0.8 } },
    { id: "symbol:b", type: "symbol", name: "b", file: "b.js", semantic: { role: "service", confidence: 0.8 } },
    ...extraNodes,
  ];
  const edges = [
    { id: "edge:contains:a", type: "contains", from: "file:a.js", to: "symbol:a", confidence: 1 },
    { id: "edge:contains:b", type: "contains", from: "file:b.js", to: "symbol:b", confidence: 1 },
    ...extraEdges,
  ];

  return {
    nodes,
    edges,
    indexes: buildIndexes(nodes, edges, { dirtyNodes: lifecycle.dirtyNodes || [] }),
    lifecycle,
  };
}

test("traceImpact follows direct calls", () => {
  const graph = makeGraph([], [
    {
      id: "edge:calls",
      type: "calls",
      from: "symbol:a",
      to: "symbol:b",
      confidence: 0.9,
      flags: { async: false, crossBoundary: false },
      evidence: [{ type: "ast", file: "a.js", line: 3, extractor: "test", reason: "call", weight: 0.9 }],
    },
  ]);

  const result = traceImpact(graph, "symbol:a", { direction: "forward" });

  assert.equal(result.errors.length, 0);
  assert.equal(result.directImpact[0].nodeId, "symbol:b");
  assert.equal(result.directImpact[0].via, "calls");
  assert.equal(result.flows[0].path[0].evidence[0].line, 3);
  assert.equal(result.requiredContext.some(item => item.nodeId === "symbol:b" && item.tier === 3), true);
});

test("traceImpact summarizes endpoints, events, subscribers, data entities, and external calls", () => {
  const graph = makeGraph([
    { id: "endpoint:GET /items", type: "api-endpoint", name: "GET /items", semantic: { role: "api-endpoint", confidence: 0.9 } },
    { id: "event:ItemChanged", type: "event", name: "ItemChanged", semantic: { role: "event", confidence: 1 } },
    { id: "data:Item", type: "data-entity", name: "Item", semantic: { role: "data-entity", confidence: 0.9 } },
    { id: "external:https://api.example.test", type: "external-dependency", name: "https://api.example.test", semantic: { role: "external-dependency", confidence: 0.8 } },
    { id: "symbol:subscriber", type: "symbol", name: "subscriber", file: "b.js", semantic: { role: "event-subscriber", confidence: 0.9 } },
  ], [
    { id: "edge:contains:subscriber", type: "contains", from: "file:b.js", to: "symbol:subscriber", confidence: 1 },
    { id: "edge:handles", type: "http-handles", from: "symbol:a", to: "endpoint:GET /items", confidence: 0.95, flags: { async: false, crossBoundary: false }, evidence: [{ type: "route", file: "a.js", reason: "route", weight: 0.95 }] },
    { id: "edge:publishes", type: "publishes", from: "symbol:a", to: "event:ItemChanged", confidence: 0.95, flags: { async: true, crossBoundary: true }, evidence: [{ type: "event", file: "a.js", reason: "publish", weight: 0.95 }] },
    { id: "edge:subscribes", type: "subscribes", from: "symbol:subscriber", to: "event:ItemChanged", confidence: 0.9, flags: { async: true, crossBoundary: true }, evidence: [{ type: "event", file: "b.js", reason: "subscribe", weight: 0.9 }] },
    { id: "edge:writes", type: "writes", from: "symbol:a", to: "data:Item", confidence: 0.85, flags: { async: false, crossBoundary: false }, evidence: [{ type: "data", file: "a.js", reason: "write", weight: 0.85 }] },
    { id: "edge:http", type: "http-calls", from: "symbol:a", to: "external:https://api.example.test", confidence: 0.8, flags: { async: false, crossBoundary: true }, evidence: [{ type: "ast", file: "a.js", reason: "fetch", weight: 0.8 }] },
  ]);

  const result = traceImpact(graph, "symbol:a", { direction: "both", maxDepth: 3 });

  assert.equal(result.summaries.affectedEndpoints[0].nodeId, "endpoint:GET /items");
  assert.equal(result.summaries.emittedEvents[0].nodeId, "event:ItemChanged");
  assert.equal(result.summaries.subscribers[0].nodeId, "symbol:subscriber");
  assert.equal(result.summaries.dataEntities[0].nodeId, "data:Item");
  assert.equal(result.summaries.externalCalls[0].nodeId, "external:https://api.example.test");
});

test("traceImpact supports reverse traversal", () => {
  const graph = makeGraph([], [
    { id: "edge:calls", type: "calls", from: "symbol:a", to: "symbol:b", confidence: 0.9 },
  ]);

  const result = traceImpact(graph, "symbol:b", { direction: "reverse" });

  assert.equal(result.errors.length, 0);
  assert.equal(result.directImpact[0].nodeId, "symbol:a");
});

test("traceImpact follows publish event subscribe flow", () => {
  const graph = makeGraph([
    { id: "event:DeviceUpdated", type: "event", name: "DeviceUpdated", semantic: { role: "event", confidence: 1 } },
    { id: "file:c.js", type: "file", file: "c.js" },
    { id: "symbol:c", type: "symbol", name: "c", file: "c.js", semantic: { role: "event-subscriber", confidence: 0.9 } },
  ], [
    { id: "edge:contains:c", type: "contains", from: "file:c.js", to: "symbol:c", confidence: 1 },
    { id: "edge:publishes", type: "publishes", from: "symbol:a", to: "event:DeviceUpdated", confidence: 0.95, flags: { async: true, crossBoundary: true } },
    { id: "edge:subscribes", type: "subscribes", from: "symbol:c", to: "event:DeviceUpdated", confidence: 0.9, flags: { async: true, crossBoundary: true } },
  ]);

  const result = traceImpact(graph, "symbol:a", { direction: "both", maxDepth: 3 });

  assert.equal(result.errors.length, 0);
  assert.ok(result.indirectImpact.some(item => item.nodeId === "symbol:c"));
  assert.equal(result.riskLevel, "high");
  assert.ok(result.flows.some(flow => flow.async && flow.crossBoundary));
});

test("traceImpact filters low-confidence paths", () => {
  const graph = makeGraph([], [
    { id: "edge:calls", type: "calls", from: "symbol:a", to: "symbol:b", confidence: 0.2 },
  ]);

  const result = traceImpact(graph, "symbol:a", { direction: "forward", minConfidence: 0.5 });

  assert.equal(result.directImpact.length, 0);
  assert.ok(result.warnings.some(warning => warning.includes("No impact edges")));
});

test("traceImpact reports unknown symbol as hard error", () => {
  const result = traceImpact(makeGraph(), "symbol:missing");

  assert.deepEqual(result.errors, ["symbol not found"]);
});

test("traceImpact handles empty graph", () => {
  const result = traceImpact({ nodes: [], edges: [], indexes: buildIndexes([], []) }, "symbol:a");

  assert.equal(result.confidence, 0);
  assert.ok(result.warnings.some(warning => warning.includes("empty")));
});

test("traceImpact lowers confidence for stale graph", () => {
  const graph = makeGraph([], [
    { id: "edge:calls", type: "calls", from: "symbol:a", to: "symbol:b", confidence: 0.9 },
  ], {
    stale: true,
    confidencePenalty: 0.2,
    warnings: ["Graph was built for commit old but current HEAD is new"],
  });

  const result = traceImpact(graph, "symbol:a", { direction: "forward" });

  assert.equal(result.confidence < 0.9, true);
  assert.ok(result.warnings.some(warning => warning.includes("commit old")));
});

test("traceImpact strict mode refuses stale or dirty graph", () => {
  const stale = traceImpact(makeGraph([], [], { stale: true }), "symbol:a", { strict: true });
  const dirty = traceImpact(makeGraph([], [], { dirty: true, dirtyNodes: ["symbol:a"] }), "symbol:a", { strict: true });

  assert.ok(stale.errors.includes("stale graph"));
  assert.ok(dirty.errors.includes("dirty graph"));
});
