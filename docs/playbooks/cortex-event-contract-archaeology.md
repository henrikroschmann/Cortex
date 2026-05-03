# Cortex Event Contract Archaeology Playbook

This playbook demonstrates how to uncover the real meaning of an event, who publishes it, who consumes it, and how risky it is to change.

The key insight: **Event contracts are code, graph, and risk combined.**

---

## User Intent

> “What does this event really mean, who emits it, who depends on it, and how risky is it to change?”

This is event-driven system archaeology and risk analysis.

---

## Focus

- Event name
- Publisher
- Consumers
- Payload fields
- Field usage by consumer
- Dead fields
- Breaking-change risk
- Versioning gaps
- Test coverage

---

## Output

- `event-contract-report.json`
- `event-contract-usage.md`
- `event-field-usage.json`
- `event-risk-summary.md`

---

## Phase 1: Find the Event Definition

### Step 1.1: Analyze the repo

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Locate the event symbol

```bash
grep -R "TaskUpdated\|TaskCompleted\|DeviceUpdated" examples/task-service/src --include="*.ts" | head -40
```

### Step 1.3: Identify the publisher

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const eventId = "typescript:src/events/task-events.ts:TaskCompleted";
const publishers = edges.filter(e => e.target === eventId && e.kind === "publish");
console.log(publishers);
'
```

---

## Phase 2: Find Consumers and Payload Usage

### Step 2.1: Find consumer edges

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const eventId = "typescript:src/events/task-events.ts:TaskCompleted";
const consumers = edges.filter(e => e.source === eventId && e.kind === "consume");
fs.writeFileSync("examples/task-service/.cortex/event-contract-consumers.json", JSON.stringify(consumers, null, 2));
console.log(`Found ${consumers.length} consumers.`);
'
```

### Step 2.2: Extract payload field usage

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const payload = nodes.find(n => n.id.includes("TaskCompletedPayload") || n.id.includes("TaskCompleted"));
const usage = edges.filter(e => e.kind === "field_access" && e.target === payload?.id);
fs.writeFileSync("examples/task-service/.cortex/event-field-usage.json", JSON.stringify({ payload: payload?.id, usage }, null, 2));
console.log(`Wrote field usage for payload ${payload?.id}`);
'
```

---

## Phase 3: Evaluate Risk

### Step 3.1: Determine dead fields

```bash
node --input-type=module -e '
import fs from "node:fs";
const payload = JSON.parse(fs.readFileSync("examples/task-service/.cortex/event-field-usage.json", "utf8"));
const fields = payload.usage.map(u => u.field).filter(Boolean);
console.log("fields used:", Array.from(new Set(fields)).join(", ")); 
'
```

### Step 3.2: Create the event contract report

```bash
cat > examples/task-service/.cortex/event-contract-report.json <<'EOF'
{
  "event": "TaskCompleted",
  "publishers": ["TaskService"],
  "consumers": ["SubscriberService", "AnalyticsService"],
  "fields": [
    { "name": "taskId", "used_by": ["SubscriberService", "AnalyticsService"], "required": true },
    { "name": "completedAt", "used_by": ["AnalyticsService"], "required": true },
    { "name": "legacyComputerId", "used_by": [], "required": false, "candidate_for_removal": true }
  ],
  "risk": "high",
  "reason": "TaskCompleted is consumed by multiple services and has dead legacy fields.",
  "versioning": ["no explicit version field", "no schema evolution metadata"]
}
EOF
```

### Step 3.3: Summarize contract risk

```bash
cat > examples/task-service/.cortex/event-risk-summary.md <<'EOF'
# Event Contract Risk Summary

## Event: TaskCompleted

- Publisher: TaskService
- Consumers: SubscriberService, AnalyticsService
- Risk: high
- Breaking fields: taskId, completedAt
- Candidate dead fields: legacyComputerId
- Versioning gap: no version metadata or schema evolution annotations

## Recommended action
- Remove dead fields only after consumer validation
- Add explicit event versioning or schema metadata
- Add contract tests for each consumer
EOF
```

---

## Why this is unique

- Generic tools can find event names, but not risk-ranked publisher/consumer usage.
- Cortex combines graph relationships with payload field analysis and consumer evidence.
- It can distinguish between actual contract use and dead or legacy fields.

---

## Guardrails

- Never remove fields without consumer confirmation.
- Validate event versioning assumptions before operation.
- Treat deprecated fields as “candidate for removal,” not immediate deletion.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
