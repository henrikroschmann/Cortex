import test from "node:test";
import assert from "node:assert/strict";
import { generateGraph } from "../../../src/core/graph/generate-graph.js";
import { validateGraph } from "../../../src/core/graph/validate-graph.js";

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

test("generateGraph binds C# endpoint facts to handler symbols", () => {
  const graph = generateGraph({
    signatures: {
      csharp: {
        "src/ItemsController.cs": {
          namespace: "App.Api",
          types: [
            {
              name: "ItemsController",
              kind: "class",
              members: ["IActionResult Complete(string id)"],
              constructors: [],
              invocations: [],
            },
          ],
        },
      },
      typescript: {},
    },
    facts: {
      byFile: {
        "src/ItemsController.cs": [
          {
            file: "src/ItemsController.cs",
            kind: "api-endpoint",
            name: "POST /items/{id}/complete",
            confidence: 0.92,
            route: { method: "POST", path: "/items/{id}/complete", target: "Complete", line: 12 },
            line: 12,
            language: "csharp",
            namespace: "App.Api",
            typeName: "ItemsController",
            subjectSymbolId: "csharp:App.Api.ItemsController.Complete",
            provenance: { file: "src/ItemsController.cs", detector: "csharp-aspnet-route", reason: "route", confidence: 0.92, line: 12 },
          },
        ],
      },
    },
    relations: { relations: [] },
  });

  assert.ok(graph.edges.some(edge =>
    edge.type === "http-handles"
    && edge.from === "csharp:App.Api.ItemsController.Complete"
    && edge.to === "endpoint:POST /items/{id}/complete"
  ));
});
