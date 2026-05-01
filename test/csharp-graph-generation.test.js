import test from "node:test";
import assert from "node:assert/strict";
import { generateGraph } from "../src/core/graph/generate-graph.js";
import { validateGraph } from "../src/core/graph/validate-graph.js";

test("generateGraph creates valid C# graph nodes for partial types and overloads", () => {
  const graph = generateGraph({
    signatures: {
      csharp: {
        "src/User.Part1.cs": {
          namespace: "App",
          types: [
            {
              name: "User",
              kind: "class",
              members: ["void Save(string name)", "void Save(int id)"],
              constructors: [],
              invocations: ["Save"],
            },
          ],
        },
        "src/User.Part2.cs": {
          namespace: "App",
          types: [
            {
              name: "User",
              kind: "class",
              members: ["void Load()"],
              constructors: [],
              invocations: ["Load"],
            },
          ],
        },
      },
      typescript: {},
    },
    facts: { byFile: {} },
    relations: { relations: [] },
  });

  const validation = validateGraph(graph);
  assert.equal(validation.valid, true, JSON.stringify(validation.errors, null, 2));

  const typeIds = graph.nodes
    .filter(node => node.type === "symbol" && node.symbolKind === "class")
    .map(node => node.id)
    .sort();
  assert.deepEqual(typeIds, [
    "csharp:App.User@src/User.Part1.cs",
    "csharp:App.User@src/User.Part2.cs",
  ]);

  const saveIds = graph.nodes
    .filter(node => node.type === "symbol" && node.name === "Save")
    .map(node => node.id);
  assert.equal(saveIds.length, 2);
  assert.equal(new Set(saveIds).size, 2);
});

test("generateGraph adds low-confidence C# call edges from syntactic invocations", () => {
  const graph = generateGraph({
    signatures: {
      csharp: {
        "src/Service.cs": {
          namespace: "App",
          types: [
            {
              name: "Service",
              kind: "class",
              members: ["void Run()", "void Helper()"],
              constructors: [],
              invocations: ["Helper"],
            },
          ],
        },
      },
      typescript: {},
    },
    facts: { byFile: {} },
    relations: { relations: [] },
  });

  const calls = graph.edges.filter(edge => edge.type === "calls");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].from, "csharp:App.Service");
  assert.equal(calls[0].to, "csharp:App.Service.Helper");
  assert.equal(calls[0].confidence, 0.55);
});
