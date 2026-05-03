import test from "node:test";
import assert from "node:assert/strict";
import { buildIndexes } from "../../../src/core/graph/build-indexes.js";
import { validateGraph } from "../../../src/core/graph/validate-graph.js";

function graph(nodes, edges) {
  return { nodes, edges, indexes: buildIndexes(nodes, edges) };
}

test("validateGraph rejects duplicate node ids", () => {
  const result = validateGraph(graph(
    [
      { id: "file:a.js", type: "file", file: "a.js" },
      { id: "file:a.js", type: "file", file: "a.js" },
    ],
    []
  ));

  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.code === "duplicate-node-id"));
});

test("validateGraph rejects duplicate edge ids", () => {
  const nodes = [
    { id: "file:a.js", type: "file", file: "a.js" },
    { id: "file:b.js", type: "file", file: "b.js" },
  ];
  const result = validateGraph({ nodes, edges: [
    { id: "edge:1", type: "imports", from: "file:a.js", to: "file:b.js" },
    { id: "edge:1", type: "imports", from: "file:b.js", to: "file:a.js" },
  ] });

  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.code === "duplicate-edge-id"));
});

test("validateGraph rejects missing edge endpoints", () => {
  const result = validateGraph(graph(
    [{ id: "file:a.js", type: "file", file: "a.js" }],
    [{ id: "edge:1", type: "imports", from: "file:a.js", to: "file:missing.js" }]
  ));

  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.code === "missing-edge-to"));
});

test("validateGraph rejects circular contains edges", () => {
  const result = validateGraph(graph(
    [
      { id: "file:a.js", type: "file", file: "a.js" },
      { id: "file:b.js", type: "file", file: "b.js" },
    ],
    [
      { id: "edge:1", type: "contains", from: "file:a.js", to: "file:b.js" },
      { id: "edge:2", type: "contains", from: "file:b.js", to: "file:a.js" },
    ]
  ));

  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.code === "circular-contains"));
});

test("validateGraph rejects event nodes with location ranges", () => {
  const result = validateGraph(graph(
    [{ id: "event:DeviceUpdated", type: "event", location: { file: "events.js", start: 1, end: 2 } }],
    []
  ));

  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.code === "event-has-location"));
});

test("validateGraph rejects symbol without file ownership", () => {
  const result = validateGraph(graph(
    [{ id: "symbol:a", type: "symbol", name: "a" }],
    []
  ));

  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.code === "symbol-missing-file"));
  assert.ok(result.errors.some(error => error.code === "symbol-file-ownership"));
});

