import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { normalizeArchitectureFacts } from "../../../src/core/architecture-facts.js";
import { getCapabilitiesReport } from "../../../src/core/capabilities-report.js";
import { generateGraph } from "../../../src/core/graph/generate-graph.js";
import { validateGraph } from "../../../src/core/graph/validate-graph.js";
import { checkArchitectureCompliance } from "../../../src/core/compliance.js";
import { createFeaturePlan } from "../../../src/core/feature-plan.js";
import { createServiceBlueprint, extractPatternPackage } from "../../../src/core/patterns.js";
import { createProgram } from "../../../src/cli.mjs";

function writeJson(path, value) {
  fs.mkdirSync(dirname(path), { recursive: true });
  fs.writeFileSync(path, JSON.stringify(value, null, 2));
}

test("generateGraph emits typed architecture nodes and evidence-backed edges", () => {
  const rawFacts = {
    byFile: {
      "src/tasks.ts": [
        {
          file: "src/tasks.ts",
          kind: "api-endpoint",
          name: "GET /tasks",
          confidence: 0.9,
          line: 4,
          route: { method: "GET", path: "/tasks", handler: "listTasks", line: 4 },
          language: "typescript",
          subjectSymbolId: "typescript:src/tasks.ts:listTasks",
          provenance: { file: "src/tasks.ts", detector: "ts-express-route", reason: "route", confidence: 0.9, line: 4 },
        },
        {
          file: "src/tasks.ts",
          kind: "event-publisher",
          name: "TaskCompleted",
          confidence: 0.8,
          line: 8,
          event: { invocation: "publisher.publish", sourceFunction: "listTasks", line: 8 },
          language: "typescript",
          subjectSymbolId: "typescript:src/tasks.ts:listTasks",
          provenance: { file: "src/tasks.ts", detector: "ts-event-publish-call", reason: "publish", confidence: 0.8, line: 8 },
        },
        {
          file: "src/tasks.ts",
          kind: "config-key",
          name: "TASK_API_URL",
          confidence: 0.82,
          line: 2,
          provenance: { file: "src/tasks.ts", detector: "ts-process-env", reason: "env", confidence: 0.82, line: 2 },
        },
      ],
    },
  };
  const relations = {
    relations: [
      {
        from: "src/tasks.ts",
        to: "express",
        type: "imports-external",
        confidence: 0.8,
        provenance: { file: "src/tasks.ts", detector: "import-graph", reason: "external import", confidence: 0.8 },
      },
    ],
  };
  const architectureFacts = normalizeArchitectureFacts({ facts: rawFacts, relations });
  const graph = generateGraph({
    signatures: {
      typescript: {
        "src/tasks.ts": {
          language: "typescript",
          imports: [{ source: "express", kind: "default" }],
          functions: [{ name: "listTasks", exported: true }],
          components: [],
          hooks: [],
          classes: [],
        },
      },
      csharp: {},
    },
    facts: rawFacts,
    relations,
    architectureFacts,
  });

  assert.ok(architectureFacts.facts.some(fact => fact.type === "api.endpoint" && fact.extractor === "ts-express-route"));
  assert.ok(graph.nodes.some(node => node.type === "api-endpoint" && node.name === "GET /tasks"));
  assert.ok(graph.nodes.some(node => node.type === "event" && node.name === "TaskCompleted"));
  assert.ok(graph.nodes.some(node => node.type === "config-key" && node.name === "TASK_API_URL"));
  assert.ok(graph.nodes.some(node => node.type === "external-dependency" && node.name === "express"));
  assert.ok(graph.edges.some(edge => edge.type === "publishes" && edge.evidence[0].extractor === "ts-event-publish-call"));
  assert.ok(graph.edges.some(edge => edge.type === "http-handles" && edge.from === "typescript:src/tasks.ts:listTasks"));

  const validation = validateGraph(graph);
  assert.equal(validation.valid, true, JSON.stringify(validation.errors, null, 2));
});

test("compliance and pattern commands produce plan-only artifacts", () => {
  const root = mkdtempSync(join(tmpdir(), "cortex-architecture-intelligence-"));
  const graphDir = join(root, ".cortex", "graph");
  const nodes = [
    { id: "file:src/WorkItemService.cs", type: "file", file: "src/WorkItemService.cs", semantic: { role: "service", confidence: 0.8 } },
    { id: "csharp:App.WorkItemService", type: "symbol", name: "WorkItemService", file: "src/WorkItemService.cs", semantic: { role: "service", confidence: 0.9 } },
  ];
  const edges = [
    {
      id: "edge:contains",
      type: "contains",
      from: "file:src/WorkItemService.cs",
      to: "csharp:App.WorkItemService",
      attributes: {},
      confidence: 1,
      evidence: [{ type: "ast", file: "src/WorkItemService.cs", reason: "type belongs to file", weight: 1 }],
      flags: { async: false, crossBoundary: false },
    },
  ];

  writeJson(join(graphDir, "nodes.json"), nodes);
  writeJson(join(graphDir, "edges.json"), edges);
  writeJson(join(graphDir, "facts.json"), {
    version: "architecture-facts-v2",
    generatedAtUtc: "2026-05-01T00:00:00.000Z",
    facts: [
      {
        id: "fact:event.publish:1",
        type: "event.publish",
        subject: "file:src/WorkItemService.cs",
        object: "WorkItemCompleted",
        file: "src/WorkItemService.cs",
        line: 10,
        extractor: "test",
        confidence: 0.9,
        evidenceText: "Publish WorkItemCompleted",
        reason: "test event publish",
        attributes: {},
      },
    ],
  });
  fs.mkdirSync(join(root, "docs", "decisions"), { recursive: true });
  fs.writeFileSync(join(root, "docs", "decisions", "ADR-0001.md"), "---\ndetectors:\n  - event-publisher-requires-outbox\n---\n# ADR 0001\n\n- Services must preserve evidence.\n");

  const report = checkArchitectureCompliance({ repo: root, adrDir: "docs/decisions", graphDir: ".cortex/graph" });
  assert.equal(report.status, "violations_found");
  assert.equal(report.summary.total, 1);
  assert.equal(report.summary.detectorFail, 1);
  assert.equal(fs.existsSync(join(root, ".cortex", "reports", "architecture-compliance.json")), true);

  const pattern = extractPatternPackage({
    sourceService: "WorkItemService",
    graphDir,
    out: join(root, ".cortex", "patterns", "work-item.json"),
  });
  assert.equal(pattern.status, undefined);
  assert.ok(pattern.roles.service.length >= 1);
  assert.ok(pattern.layers.messaging.facts.length >= 1);

  const blueprint = createServiceBlueprint({
    name: "ReminderService",
    fromPattern: join(root, ".cortex", "patterns", "work-item.json"),
    out: join(root, ".cortex", "blueprints", "reminder.json"),
  });
  assert.equal(blueprint.status, "plan_only");
  assert.equal(blueprint.name, "ReminderService");
  assert.deepEqual(blueprint.eventsToPublish, ["WorkItemCompleted"]);
  assert.ok(blueprint.manualReviewRequired.includes("api layer has insufficient evidence."));

  const featurePlan = createFeaturePlan({
    task: "add reminder notifications",
    target: "csharp:App.WorkItemService",
    graphDir,
    patternsDir: join(root, ".cortex", "patterns"),
    complianceReport: join(root, ".cortex", "reports", "architecture-compliance.json"),
    out: join(root, ".cortex", "feature-plan.json"),
  });
  assert.equal(featurePlan.feature, "add reminder notifications");
  assert.ok(featurePlan.filesToModify.includes("src/WorkItemService.cs"));
  assert.ok(featurePlan.contractsTouched.includes("adr:adr-0001"));

  const cliOut = join(root, ".cortex", "feature-plan-cli.json");
  createProgram().parse([
    "node",
    "cortex",
    "feature",
    "plan",
    "add reminder notifications",
    "--target",
    "csharp:App.WorkItemService",
    "--graph",
    graphDir,
    "--patterns",
    join(root, ".cortex", "patterns"),
    "--compliance",
    join(root, ".cortex", "reports", "architecture-compliance.json"),
    "--out",
    cliOut,
  ]);
  assert.equal(JSON.parse(fs.readFileSync(cliOut, "utf8")).feature, "add reminder notifications");
});

test("capabilities report and CLI command expose runtime boundaries", () => {
  const report = getCapabilitiesReport();
  assert.ok(report.capabilities.some(item => item.capability === "feature_planning" && item.status === "preview"));
  assert.ok(report.capabilities.some(item => item.capability === "production_mcp_runtime" && item.status === "target"));

  assert.match(createProgram().helpInformation(), /capabilities/);
});
