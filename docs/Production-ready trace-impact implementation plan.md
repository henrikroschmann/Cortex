# Production-ready `trace-impact` implementation plan

Goal:

```bash
cortex trace-impact csharp:DeviceService.UpdateDevice
```

Output:

```json
{
  "symbol": "csharp:DeviceService.UpdateDevice",
  "riskLevel": "medium",
  "confidence": 0.78,
  "directImpact": [],
  "indirectImpact": [],
  "flows": [],
  "requiredContext": [],
  "warnings": []
}
```

---

# 0. Architectural placement

Use this layering:

```text
src/index.mjs
  → command routing

src/tools/trace-impact/index.js
  → deterministic impact traversal engine

src/tools/relations/index.js
  → produces graph edges

src/tools/semantic-index/index.js
  → enriches symbols/roles

src/skills/trace-impact/SKILL.md
  → agent-facing reasoning instructions
```

Important:

> `trace-impact` should be a tool first.
> The skill should explain how an agent uses it, interprets risk, and requests context.

---

# 1. Add graph output contract

Create:

```text
src/core/graph/schema.js
```

With these core shapes:

```js
export const EdgeTypes = {
  CALLS: "calls",
  PUBLISHES: "publishes",
  SUBSCRIBES: "subscribes",
  READS: "reads",
  WRITES: "writes",
  CONTAINS: "contains",
  IMPORTS: "imports"
};

export const NodeTypes = {
  SYMBOL: "symbol",
  FILE: "file",
  EVENT: "event",
  SERVICE: "service",
  DATA_ENTITY: "data-entity"
};
```

Expected graph:

```json
{
  "version": "1",
  "commit": "git-sha",
  "nodes": [],
  "edges": [],
  "indexes": {
    "nodesById": {},
    "outgoingByNode": {},
    "incomingByNode": {},
    "edgesByType": {},
    "nodesByFile": {},
    "nodesByRole": {}
  }
}
```

---

# 2. Extend your existing analyzers to emit graph nodes

You already have:

```text
src/tools/ast-csharp/Program.cs
src/tools/ast-ts/index.js
src/tools/merge-signatures/index.js
src/tools/relations/index.js
```

Make the pipeline produce:

```text
.cortex/graph/nodes.json
.cortex/graph/edges.json
.cortex/graph/indexes.json
```

Minimum viable node:

```json
{
  "id": "csharp:DeviceService.UpdateDevice",
  "type": "symbol",
  "kind": "method",
  "language": "csharp",
  "name": "UpdateDevice",
  "container": "DeviceService",
  "file": "src/DeviceService.cs",
  "range": {
    "startLine": 42,
    "endLine": 91
  },
  "hashes": {
    "signature": "sha256",
    "body": "sha256"
  },
  "semantic": {
    "role": "unknown",
    "confidence": 0
  }
}
```

---

# 3. Extend `relations` to emit impact-relevant edges

Your `src/tools/relations/index.js` should become the main producer of graph edges.

Minimum edge:

```json
{
  "id": "edge:calls:csharp:A:csharp:B",
  "type": "calls",
  "from": "csharp:A",
  "to": "csharp:B",
  "confidence": 0.95,
  "evidence": [
    {
      "type": "ast",
      "file": "src/A.cs",
      "line": 12
    }
  ],
  "flags": {
    "async": false,
    "crossBoundary": false
  }
}
```

Start with these edge types:

```text
calls
publishes
subscribes
reads
writes
contains
imports
```

Priority order:

1. `calls`
2. `publishes`
3. `subscribes`
4. `writes`
5. `reads`

Do not overbuild `reads/writes` early. They can be weak-confidence edges.

---

# 4. Add semantic role enrichment

Create:

```text
src/tools/facts/semantic-roles.js
```

Rule-based first.

```js
export function inferSemanticRole(node, outgoingEdges, incomingEdges) {
  const publishes = outgoingEdges.some(e => e.type === "publishes");
  const subscribes = outgoingEdges.some(e => e.type === "subscribes");
  const writes = outgoingEdges.some(e => e.type === "writes");

  if (publishes && writes) {
    return {
      role: "command-handler",
      confidence: 0.85,
      signals: ["writes-data", "publishes-event"]
    };
  }

  if (subscribes && writes) {
    return {
      role: "projection-handler",
      confidence: 0.8,
      signals: ["subscribes-event", "writes-data"]
    };
  }

  if (!writes && node.kind === "method") {
    return {
      role: "query-or-pure-function",
      confidence: 0.55,
      signals: ["no-write-detected"]
    };
  }

  return {
    role: "unknown",
    confidence: 0.2,
    signals: []
  };
}
```

This matters because `trace-impact` should rank impact differently depending on role.

---

# 5. Create the trace-impact tool

Add:

```text
src/tools/trace-impact/index.js
```

CLI usage:

```bash
node src/tools/trace-impact/index.js --symbol csharp:DeviceService.UpdateDevice
```

Later:

```bash
cortex trace-impact csharp:DeviceService.UpdateDevice
```

---

# 6. Core algorithm

## Impact traversal rules

From the starting symbol:

### Direct impact

Follow:

```text
calls
publishes
writes
```

Also reverse-follow:

```text
incoming calls
incoming subscribes for published events
incoming reads for written data
```

### Indirect impact

Continue traversal up to depth 3.

Recommended default:

```js
const DEFAULT_TRACE_OPTIONS = {
  maxDepth: 3,
  minConfidence: 0.45,
  includeWeakEdges: true,
  edgeWeights: {
    calls: 0.9,
    publishes: 0.95,
    subscribes: 0.9,
    writes: 0.85,
    reads: 0.65,
    imports: 0.35,
    contains: 0.2
  }
};
```

---

# 7. Implementation skeleton

```js
// src/tools/trace-impact/index.js

import fs from "node:fs";
import path from "node:path";

const DEFAULT_OPTIONS = {
  maxDepth: 3,
  minConfidence: 0.45,
  edgeWeights: {
    calls: 0.9,
    publishes: 0.95,
    subscribes: 0.9,
    writes: 0.85,
    reads: 0.65,
    imports: 0.35,
    contains: 0.2
  }
};

export function traceImpact(graph, startNodeId, options = {}) {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  const startNode = graph.indexes.nodesById[startNodeId];

  if (!startNode) {
    return {
      symbol: startNodeId,
      riskLevel: "unknown",
      confidence: 0,
      directImpact: [],
      indirectImpact: [],
      flows: [],
      requiredContext: [],
      warnings: [`Symbol not found: ${startNodeId}`]
    };
  }

  const visited = new Set([startNodeId]);
  const queue = [
    {
      nodeId: startNodeId,
      depth: 0,
      path: [],
      confidence: 1
    }
  ];

  const impacts = [];

  while (queue.length > 0) {
    const current = queue.shift();

    if (current.depth >= opts.maxDepth) continue;

    const edges = getImpactEdges(graph, current.nodeId);

    for (const edge of edges) {
      const weight = opts.edgeWeights[edge.type] ?? 0.5;
      const edgeConfidence = edge.confidence ?? 0.5;
      const confidence = current.confidence * weight * edgeConfidence;

      if (confidence < opts.minConfidence) continue;

      const nextNodeId = edge.to === current.nodeId ? edge.from : edge.to;

      const nextPath = [
        ...current.path,
        {
          edgeId: edge.id,
          type: edge.type,
          from: edge.from,
          to: edge.to,
          confidence
        }
      ];

      impacts.push({
        nodeId: nextNodeId,
        depth: current.depth + 1,
        via: edge.type,
        confidence,
        path: nextPath
      });

      if (!visited.has(nextNodeId)) {
        visited.add(nextNodeId);
        queue.push({
          nodeId: nextNodeId,
          depth: current.depth + 1,
          path: nextPath,
          confidence
        });
      }
    }
  }

  const directImpact = impacts.filter(x => x.depth === 1);
  const indirectImpact = impacts.filter(x => x.depth > 1);

  const flows = buildFlows(graph, impacts);
  const riskLevel = classifyRisk(startNode, impacts, flows);
  const confidence = aggregateConfidence(impacts);

  return {
    symbol: startNodeId,
    startNode,
    riskLevel,
    confidence,
    directImpact,
    indirectImpact,
    flows,
    requiredContext: buildRequiredContext(graph, startNode, impacts),
    warnings: buildWarnings(graph, startNode, impacts)
  };
}

function getImpactEdges(graph, nodeId) {
  const outgoing = graph.indexes.outgoingByNode[nodeId] ?? [];
  const incoming = graph.indexes.incomingByNode[nodeId] ?? [];

  return [...outgoing, ...incoming].filter(edge =>
    [
      "calls",
      "publishes",
      "subscribes",
      "reads",
      "writes"
    ].includes(edge.type)
  );
}

function aggregateConfidence(impacts) {
  if (impacts.length === 0) return 0.6;
  const avg =
    impacts.reduce((sum, x) => sum + x.confidence, 0) / impacts.length;

  return Number(avg.toFixed(2));
}

function classifyRisk(startNode, impacts, flows) {
  const hasCrossBoundary = impacts.some(i =>
    i.path.some(p => p.crossBoundary)
  );

  const eventFlowCount = flows.filter(f => f.kind === "event-flow").length;
  const writeImpactCount = impacts.filter(i => i.via === "writes").length;

  if (eventFlowCount > 0 || hasCrossBoundary || writeImpactCount > 2) {
    return "high";
  }

  if (impacts.length >= 5) {
    return "medium";
  }

  return "low";
}

function buildFlows(graph, impacts) {
  return impacts
    .filter(i =>
      i.path.some(p => p.type === "publishes" || p.type === "subscribes")
    )
    .map(i => ({
      kind: "event-flow",
      confidence: i.confidence,
      path: i.path
    }));
}

function buildRequiredContext(graph, startNode, impacts) {
  const nodeIds = new Set([
    startNode.id,
    ...impacts.map(i => i.nodeId)
  ]);

  return [...nodeIds].map(id => {
    const node = graph.indexes.nodesById[id];

    return {
      nodeId: id,
      file: node?.file,
      role: node?.semantic?.role ?? "unknown",
      reason: id === startNode.id ? "start-symbol" : "impact-path"
    };
  });
}

function buildWarnings(graph, startNode, impacts) {
  const warnings = [];

  if (impacts.length === 0) {
    warnings.push("No impact edges found. Graph may be incomplete.");
  }

  const weak = impacts.filter(i => i.confidence < 0.6);

  if (weak.length > 0) {
    warnings.push(`${weak.length} impact paths have weak confidence.`);
  }

  if (!startNode.semantic || startNode.semantic.role === "unknown") {
    warnings.push("Start symbol has unknown semantic role.");
  }

  return warnings;
}
```

---

# 8. Fix one bug in the skeleton

In `classifyRisk`, this line:

```js
p.crossBoundary
```

Should read from edge flags, but the current path item does not include it.

So when creating path entries, include flags:

```js
{
  edgeId: edge.id,
  type: edge.type,
  from: edge.from,
  to: edge.to,
  confidence,
  flags: edge.flags ?? {}
}
```

Then:

```js
const hasCrossBoundary = impacts.some(i =>
  i.path.some(p => p.flags?.crossBoundary)
);
```

---

# 9. Add CLI routing in `src/index.mjs`

Add command:

```js
import { traceImpact } from "./tools/trace-impact/index.js";
import { loadGraph } from "./core/graph/load-graph.js";

const [, , command, symbol] = process.argv;

if (command === "trace-impact") {
  const graph = loadGraph(".cortex/graph");
  const result = traceImpact(graph, symbol);

  console.log(JSON.stringify(result, null, 2));
}
```

Create:

```text
src/core/graph/load-graph.js
```

```js
import fs from "node:fs";
import path from "node:path";

export function loadGraph(graphDir) {
  const nodes = JSON.parse(
    fs.readFileSync(path.join(graphDir, "nodes.json"), "utf8")
  );

  const edges = JSON.parse(
    fs.readFileSync(path.join(graphDir, "edges.json"), "utf8")
  );

  const indexes = JSON.parse(
    fs.readFileSync(path.join(graphDir, "indexes.json"), "utf8")
  );

  return {
    version: "1",
    nodes,
    edges,
    indexes
  };
}
```

---

# 10. Add graph index builder

Create:

```text
src/core/graph/build-indexes.js
```

```js
export function buildIndexes(nodes, edges) {
  const nodesById = {};
  const outgoingByNode = {};
  const incomingByNode = {};
  const edgesByType = {};
  const nodesByFile = {};
  const nodesByRole = {};

  for (const node of nodes) {
    nodesById[node.id] = node;

    if (node.file) {
      nodesByFile[node.file] ??= [];
      nodesByFile[node.file].push(node.id);
    }

    const role = node.semantic?.role;

    if (role) {
      nodesByRole[role] ??= [];
      nodesByRole[role].push(node.id);
    }
  }

  for (const edge of edges) {
    outgoingByNode[edge.from] ??= [];
    outgoingByNode[edge.from].push(edge);

    incomingByNode[edge.to] ??= [];
    incomingByNode[edge.to].push(edge);

    edgesByType[edge.type] ??= [];
    edgesByType[edge.type].push(edge);
  }

  return {
    nodesById,
    outgoingByNode,
    incomingByNode,
    edgesByType,
    nodesByFile,
    nodesByRole
  };
}
```

---

# 11. Add graph validation

Create:

```text
src/core/graph/validate-graph.js
```

Checks:

```text
- every edge.from exists
- every edge.to exists
- no duplicate node ids
- no duplicate edge ids
- every symbol has file/range
- every edge has confidence
```

Validation result:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

This is not optional. Bad graph = fake intelligence.

---

# 12. Add first test fixture

Create:

```text
test/fixtures/event-flow/graph.json
```

Minimal graph:

```json
{
  "nodes": [
    {
      "id": "ts:Bff.UpdateDevice",
      "type": "symbol",
      "kind": "function",
      "file": "src/bff/updateDevice.ts",
      "semantic": { "role": "api-endpoint", "confidence": 0.8 }
    },
    {
      "id": "csharp:DeviceService.UpdateDevice",
      "type": "symbol",
      "kind": "method",
      "file": "src/DeviceService.cs",
      "semantic": { "role": "command-handler", "confidence": 0.85 }
    },
    {
      "id": "event:DeviceUpdated",
      "type": "event",
      "name": "DeviceUpdated"
    },
    {
      "id": "csharp:InventoryProjection.HandleDeviceUpdated",
      "type": "symbol",
      "kind": "method",
      "file": "src/InventoryProjection.cs",
      "semantic": { "role": "projection-handler", "confidence": 0.8 }
    }
  ],
  "edges": [
    {
      "id": "edge:1",
      "type": "calls",
      "from": "ts:Bff.UpdateDevice",
      "to": "csharp:DeviceService.UpdateDevice",
      "confidence": 0.75,
      "flags": { "crossBoundary": true }
    },
    {
      "id": "edge:2",
      "type": "publishes",
      "from": "csharp:DeviceService.UpdateDevice",
      "to": "event:DeviceUpdated",
      "confidence": 0.95,
      "flags": { "async": true, "crossBoundary": true }
    },
    {
      "id": "edge:3",
      "type": "subscribes",
      "from": "csharp:InventoryProjection.HandleDeviceUpdated",
      "to": "event:DeviceUpdated",
      "confidence": 0.9,
      "flags": { "async": true, "crossBoundary": true }
    }
  ]
}
```

Expected result:

```text
trace-impact csharp:DeviceService.UpdateDevice
→ should include InventoryProjection.HandleDeviceUpdated
→ risk should be high
→ should include event flow
```

---

# 13. Add tests

Use Node’s built-in test runner.

```text
test/trace-impact.test.js
```

```js
import test from "node:test";
import assert from "node:assert/strict";
import { traceImpact } from "../src/tools/trace-impact/index.js";
import { buildIndexes } from "../src/core/graph/build-indexes.js";

test("trace-impact follows publish-subscribe flow", () => {
  const nodes = [
    {
      id: "csharp:DeviceService.UpdateDevice",
      type: "symbol",
      semantic: { role: "command-handler", confidence: 0.85 }
    },
    {
      id: "event:DeviceUpdated",
      type: "event"
    },
    {
      id: "csharp:InventoryProjection.HandleDeviceUpdated",
      type: "symbol",
      semantic: { role: "projection-handler", confidence: 0.8 }
    }
  ];

  const edges = [
    {
      id: "edge:publish",
      type: "publishes",
      from: "csharp:DeviceService.UpdateDevice",
      to: "event:DeviceUpdated",
      confidence: 0.95,
      flags: { async: true, crossBoundary: true }
    },
    {
      id: "edge:subscribe",
      type: "subscribes",
      from: "csharp:InventoryProjection.HandleDeviceUpdated",
      to: "event:DeviceUpdated",
      confidence: 0.9,
      flags: { async: true, crossBoundary: true }
    }
  ];

  const graph = {
    nodes,
    edges,
    indexes: buildIndexes(nodes, edges)
  };

  const result = traceImpact(
    graph,
    "csharp:DeviceService.UpdateDevice"
  );

  assert.equal(result.riskLevel, "high");

  assert.ok(
    result.indirectImpact.some(
      x => x.nodeId === "csharp:InventoryProjection.HandleDeviceUpdated"
    )
  );
});
```

---

# 14. Important traversal correction for pub/sub

Naive graph traversal may stop at the event node or treat the event as the “impact,” which is not enough.

Special rule:

```text
symbol --publishes--> event <--subscribes-- handler
```

Should become an impact path:

```text
symbol → event → handler
```

Because `subscribes` points from handler to event, traversal must support reverse traversal for `subscribes`.

Your `getImpactEdges()` already includes incoming edges, so this works.

But path display should normalize direction:

```json
{
  "from": "csharp:DeviceService.UpdateDevice",
  "via": "publishes",
  "to": "event:DeviceUpdated"
},
{
  "from": "event:DeviceUpdated",
  "via": "handled-by",
  "to": "csharp:InventoryProjection.HandleDeviceUpdated"
}
```

Add a presentation layer later. Do not complicate traversal first.

---

# 15. Add result summarizer

Create:

```text
src/tools/trace-impact/summarize.js
```

Output human-readable result:

```text
Impact trace for csharp:DeviceService.UpdateDevice

Risk: HIGH
Confidence: 0.78

Direct:
- event:DeviceUpdated via publishes

Indirect:
- csharp:InventoryProjection.HandleDeviceUpdated via subscribes

Required context:
- src/DeviceService.cs
- src/InventoryProjection.cs
```

Keep JSON as primary. Human summary is secondary.

---

# 16. Add `trace-impact` skill

Create:

```text
src/skills/trace-impact/SKILL.md
```

Content:

```md
# Trace Impact Skill

Use this skill when the user asks:
- what changes if this symbol changes
- what depends on this method
- what flows are affected
- what context is needed before editing code

## Required tool
Run:

cortex trace-impact <symbol-id>

## Interpretation rules

- Treat `publishes -> subscribes` paths as async downstream impact.
- Treat `writes -> reads` as data coupling.
- Treat low-confidence paths as hypotheses, not facts.
- Always include required files before making code edits.
- If graph confidence is below 0.6, ask for deeper context or run broader analysis.

## Output format

Return:
1. Risk level
2. Direct impact
3. Indirect impact
4. Affected flows
5. Required context
6. Uncertainty/warnings
```

---

# 17. Add package script

In `package.json`:

```json
{
  "scripts": {
    "trace-impact": "node src/index.mjs trace-impact",
    "test": "node --test"
  }
}
```

Usage:

```bash
npm run trace-impact -- csharp:DeviceService.UpdateDevice
```

Or better, if your CLI already routes args:

```bash
node src/index.mjs trace-impact csharp:DeviceService.UpdateDevice
```

---

# 18. Add confidence scoring rules

Initial scoring:

| Evidence                              | Confidence |
| ------------------------------------- | ---------: |
| Direct AST call                       |       0.95 |
| Typed symbol resolution               |        0.9 |
| Event publish detected by known API   |        0.9 |
| Event subscribe detected by known API |       0.85 |
| Naming convention only                |       0.55 |
| Import-only relation                  |       0.35 |
| Text search match                     |       0.25 |

Use this rule:

```js
pathConfidence = previousConfidence * edgeConfidence * edgeTypeWeight
```

Cap at 0.99.

---

# 19. Add risk classification

Initial rules:

```text
HIGH:
- crosses async boundary
- published event has subscribers
- writes shared data
- affects command-handler or projection-handler

MEDIUM:
- multiple direct callers
- modifies internal service flow
- confidence between 0.5 and 0.75

LOW:
- isolated pure function
- no downstream impact
- only local calls
```

Output:

```json
{
  "riskLevel": "high",
  "riskReasons": [
    "Publishes event consumed by 2 handlers",
    "Crosses async boundary",
    "Start symbol is command-handler"
  ]
}
```

---

# 20. Add required-context output

This is where Cortex becomes more than a graph.

For every impact result, output:

```json
{
  "requiredContext": [
    {
      "tier": 1,
      "type": "summary",
      "reason": "orient agent"
    },
    {
      "tier": 2,
      "file": "src/DeviceService.cs",
      "reason": "start symbol"
    },
    {
      "tier": 3,
      "file": "src/InventoryProjection.cs",
      "reason": "async downstream subscriber"
    }
  ]
}
```

Rule:

```text
Start symbol file → required
Direct callers/callees → required
Published event definitions → required
Subscribers → required if async impact exists
Weak confidence nodes → optional/context-if-needed
```

---

# 21. Add stale graph detection

Before running trace:

Compare:

```text
.cortex/manifest.json commit
vs
git rev-parse HEAD
```

If mismatch:

```json
{
  "warnings": [
    "Graph was built for commit abc123 but current HEAD is def456"
  ],
  "confidencePenalty": 0.2
}
```

This is critical. Otherwise agents may use stale facts.

---

# 22. Production acceptance criteria

You are done with v1 when this works:

```bash
node src/index.mjs trace-impact csharp:DeviceService.UpdateDevice
```

And returns:

```json
{
  "riskLevel": "high",
  "directImpact": [
    {
      "nodeId": "event:DeviceUpdated",
      "via": "publishes"
    }
  ],
  "indirectImpact": [
    {
      "nodeId": "csharp:InventoryProjection.HandleDeviceUpdated",
      "via": "subscribes"
    }
  ],
  "requiredContext": [
    {
      "file": "src/DeviceService.cs"
    },
    {
      "file": "src/InventoryProjection.cs"
    }
  ]
}
```

With tests proving:

```text
- direct call traversal works
- publish/subscriber traversal works
- unknown symbol returns a warning
- stale graph lowers confidence
- low-confidence edges can be excluded
```

---

# Recommended implementation order

Do this in exactly this order:

```text
1. build-indexes.js
2. validate-graph.js
3. trace-impact/index.js with in-memory fixture
4. test/trace-impact.test.js
5. CLI command in src/index.mjs
6. graph output from relations
7. semantic role enrichment
8. requiredContext output
9. stale graph detection
10. SKILL.md
```

Do **not** start with MCP.
Do **not** start with fancy UI.
Do **not** start with LLM integration.

The differentiator is:

> deterministic impact trace → confidence → minimal required context

That is the feature that turns Cortex from repo tooling into agent-grade repository intelligence.
