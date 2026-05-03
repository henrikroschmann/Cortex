import test from "node:test";
import assert from "node:assert/strict";
import { buildIndexes } from "../../../src/core/graph/build-indexes.js";

test("buildIndexes is deterministic and does not mutate input", () => {
  const nodes = [
    { id: "symbol:b", type: "symbol", file: "b.js", semantic: { role: "service" } },
    { id: "file:b.js", type: "file", file: "b.js" },
    { id: "file:a.js", type: "file", file: "a.js" },
  ];
  const edges = [
    { id: "edge:2", type: "imports", from: "file:b.js", to: "file:a.js" },
    { id: "edge:1", type: "contains", from: "file:b.js", to: "symbol:b" },
  ];
  const before = JSON.stringify({ nodes, edges });

  const first = buildIndexes(nodes, edges);
  const second = buildIndexes([...nodes].reverse(), [...edges].reverse());

  assert.equal(JSON.stringify({ nodes, edges }), before);
  assert.deepEqual(Object.keys(first.nodesById), Object.keys(second.nodesById));
  assert.deepEqual(Object.keys(first.outgoingByNode), Object.keys(second.outgoingByNode));
  assert.deepEqual(first.nodesByFile["b.js"], ["file:b.js", "symbol:b"]);
  assert.deepEqual(first.nodesByRole.service, ["symbol:b"]);
});

test("buildIndexes builds incoming outgoing and edge type buckets", () => {
  const nodes = [
    { id: "file:a.js", type: "file", file: "a.js" },
    { id: "file:b.js", type: "file", file: "b.js" },
  ];
  const edges = [
    { id: "edge:imports", type: "imports", from: "file:a.js", to: "file:b.js" },
  ];

  const indexes = buildIndexes(nodes, edges);

  assert.equal(indexes.outgoingByNode["file:a.js"][0].id, "edge:imports");
  assert.equal(indexes.incomingByNode["file:b.js"][0].id, "edge:imports");
  assert.equal(indexes.edgesByType.imports[0].id, "edge:imports");
});

