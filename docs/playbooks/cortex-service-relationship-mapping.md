# Cortex Service Relationship Mapping Playbook

This playbook demonstrates how to map cross-service dependencies using the unified repo graph.

The key insight: **Cortex reveals service relationships from code, events, HTTP, contracts, and tests.**

---

## User Intent

> “Show how Service A and Service B are related over events or HTTP.”

The goal is to make hidden coupling explicit.

---

## Focus

- HTTP calls
- Event publishes
- Event subscribes
- Shared contracts
- Database coupling
- Config/env dependencies
- Shared libraries
- Test fixtures
- Deployment dependencies
- Feature flag coupling

---

## Outputs

- `relationship-map.md`
- `service-relation-graph.json`
- `mermaid-sequence.md`
- `risk-summary.md`

---

## Phase 1: Discover Cross-Service Edges

### Step 1.1: Analyze the repo

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Find service boundary markers

```bash
grep -R "service\|http\|publish\|subscribe\|queue\|topic" examples/task-service/src --include="*.ts" | head -60
```

### Step 1.3: Extract edge types from the graph

```bash
cat examples/task-service/.cortex/graph/edges.json | jq '[.[] | select(.kind == "http" or .kind == "publish" or .kind == "subscribe" or .kind == "contract")][0:50]'
```

---

## Phase 2: Build a Relationship Map

### Step 2.1: Generate a cross-service relationship summary

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));

const serviceRelations = [];
const serviceFor = id => id.split(":")[1]?.split("/")[1] || "unknown";

edges.forEach(edge => {
  const sourceService = serviceFor(edge.source);
  const targetService = serviceFor(edge.target);
  if (sourceService && targetService && sourceService !== targetService) {
    serviceRelations.push({
      source: sourceService,
      target: targetService,
      kind: edge.kind,
      sourceId: edge.source,
      targetId: edge.target
    });
  }
});
fs.writeFileSync("examples/task-service/.cortex/service-relation-graph.json", JSON.stringify(serviceRelations, null, 2));
console.log(`Wrote ${serviceRelations.length} cross-service relations.`);
'
```

### Step 2.2: Summarize the top relationships

```bash
cat > examples/task-service/.cortex/relationship-map.md <<'EOF'
# Service Relationship Map

## Primary couplings

1. DeviceService → InventoryService
   - via DeviceUpdated event
   - shared DeviceId contract
   - integration test fixture indicates contract dependency

2. BillingService → ReportingService
   - via HTTP `/report` call
   - reporting service subscribes to billing events
   - shared `InvoiceDto` contract

EOF
```

---

## Phase 3: Create Visual Sequences

### Step 3.1: Mermaid sequence for a relationship

```bash
cat > examples/task-service/.cortex/mermaid-sequence.md <<'EOF'
sequenceDiagram
  participant A as DeviceService
  participant B as InventoryService
  participant C as ReportingService

  A->>B: publish DeviceUpdated
  B-->>A: ack event received
  B->>C: update inventory projection
EOF
```

### Step 3.2: Describe the sequence

```bash
cat > examples/task-service/.cortex/mermaid-sequence-explanation.md <<'EOF'
# Cross-Service Sequence

DeviceService publishes DeviceUpdated. InventoryService consumes the event and updates inventory state. ReportingService then refreshes the report projection.
EOF
```

---

## Phase 4: Assess Relationship Risk

### Step 4.1: Identify coupling hotspots

```bash
node --input-type=module -e '
import fs from "node:fs";
const relations = JSON.parse(fs.readFileSync("examples/task-service/.cortex/service-relation-graph.json", "utf8"));
const grouping = {};
relations.forEach(r => {
  const key = `${r.source}->${r.target}`;
  grouping[key] = (grouping[key] || 0) + 1;
});
console.log(JSON.stringify(grouping, null, 2));
'
```

### Step 4.2: Create risk summary

```bash
cat > examples/task-service/.cortex/risk-summary.md <<'EOF'
# Relationship Risk Summary

## Highest-risk couplings

- `DeviceService -> InventoryService`
  - risk: high
  - evidence: event contract shared, consumer dependency, test fixture coupling
  - recommendation: verify contract versioning and idempotency

- `BillingService -> ReportingService`
  - risk: medium
  - evidence: synchronous HTTP call, shared invoice contract
  - recommendation: consider event-driven boundary or async API
EOF
```

---

## Why this is unique

- It surfaces cross-service relationships that code search hides.
- It uses the repo graph, not just file names.
- It connects events, HTTP, contracts, tests, and environment coupling into one relationship picture.

---

## Guardrails

- Confirm the service boundary model before trusting the relationship graph.
- Document whether a relationship is intended infrastructure coupling or an accidental dependency.
- Use risk summary to prioritize architecture review, not to blame teams.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
