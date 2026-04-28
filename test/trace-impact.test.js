import test from "node:test";
import assert from "node:assert/strict";
import { buildIndexes } from "../src/core/graph/build-indexes.js";
import { traceImpact } from "../src/tools/trace-impact/index.js";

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
    { id: "edge:calls", type: "calls", from: "symbol:a", to: "symbol:b", confidence: 0.9, flags: { async: false, crossBoundary: false } },
  ]);

  const result = traceImpact(graph, "symbol:a", { direction: "forward" });

  assert.equal(result.errors.length, 0);
  assert.equal(result.directImpact[0].nodeId, "symbol:b");
  assert.equal(result.directImpact[0].via, "calls");
  assert.equal(result.requiredContext.some(item => item.nodeId === "symbol:b" && item.tier === 3), true);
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

