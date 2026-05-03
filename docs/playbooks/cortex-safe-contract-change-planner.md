# Cortex Safe Contract Change Planner Playbook

This playbook demonstrates how to plan safe changes to DTOs, events, and public APIs by tracing consumer impact and enforcing compatibility policy.

The key insight: **Safe contract change is consumer-aware, not just producer-focused.**

---

## User Intent

> “Can I change this DTO/event/API contract safely?”

The goal is to identify consumer risk, required migration steps, and verification coverage before the change is applied.

---

## Focus

- Who consumes this field?
- Is it required?
- Is it serialized externally?
- Is it part of public API?
- Does removing it break tests?
- Is there version negotiation?

---

## Output

- `safe-change-plan.md`
- `consumer-risk-table.md`
- `required-migration-steps.md`
- `compatibility-tests.md`

---

## Phase 1: Identify the contract and its symbols

### Step 1.1: Analyze the repo

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Locate the contract symbol

```bash
grep -R "interface .*Task|type .*Task|class .*Task" examples/task-service/src --include="*.ts" | head -20
```

### Step 1.3: Pick a contract symbol

Example:

```bash
TARGET='typescript:src/events/task-events.ts:TaskCompletedPayload'
```

---

## Phase 2: Trace consumers and contract usage

### Step 2.1: Find all references

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const contract = "typescript:src/events/task-events.ts:TaskCompletedPayload";
const consumers = edges.filter(e => e.target === contract || e.source === contract);
fs.writeFileSync("examples/task-service/.cortex/contract-consumer-impact.json", JSON.stringify(consumers, null, 2));
console.log(`Found ${consumers.length} contract impact edges.`);
'
```

### Step 2.2: Extract consumer services

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/contract-consumer-impact.json", "utf8"));
const consumers = new Set(edges.map(e => e.source.split(":")[1]?.split("/")[1] || "unknown"));
console.log(Array.from(consumers));
'
```

---

## Phase 3: Evaluate field-level risk

### Step 3.1: Field usage analysis

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const payload = "typescript:src/events/task-events.ts:TaskCompletedPayload";
const fields = edges.filter(e => e.kind === "field_access" && e.target.startsWith(payload));
const usage = fields.reduce((acc, edge) => {
  const field = edge.target.split(":").pop();
  acc[field] = acc[field] || [];
  acc[field].push(edge.source);
  return acc;
}, {});
fs.writeFileSync("examples/task-service/.cortex/contract-field-usage.json", JSON.stringify(usage, null, 2));
console.log(`Wrote field usage for ${Object.keys(usage).length} fields.`);
'
```

### Step 3.2: Create consumer risk table

```bash
cat > examples/task-service/.cortex/consumer-risk-table.md <<'EOF'
# Consumer Risk Table

| Field | Consumers | Risk | Notes |
|-------|-----------|------|-------|
| taskId | TaskService, AnalyticsService | high | required for routing and storage |
| completedAt | AnalyticsService | medium | used for reporting only |
| legacyComputerId | none | low | candidate for removal |
EOF
```

---

## Phase 4: Plan the safe change

### Step 4.1: Create the safe change plan

```bash
cat > examples/task-service/.cortex/safe-change-plan.md <<'EOF'
# Safe Contract Change Plan

## Target change
Remove `legacyComputerId` from TaskCompletedPayload

## Consumers
- SubscriberService
- AnalyticsService

## Risk
- low, because no consumers use the field

## Required steps
1. Confirm no consumer uses `legacyComputerId` in runtime or docs
2. Update event schema and contract tests
3. Run full consumer regression suite
4. Deploy with feature flag or compatibility layer if needed
EOF
```

### Step 4.2: Plan compatibility tests

```bash
cat > examples/task-service/.cortex/compatibility-tests.md <<'EOF'
# Compatibility Tests

## Existing consumers
- SubscriberService contract test
- AnalyticsService contract test

## New tests
- payload contract rejects invalid fields only if strict mode enabled
- consumer deserialization handles missing `legacyComputerId`
- end-to-end event flow with updated TaskCompletedPayload
EOF
```

---

## Phase 5: Capture migration steps

### Step 5.1: Write migration guidance

```bash
cat > examples/task-service/.cortex/required-migration-steps.md <<'EOF'
# Required Migration Steps

1. Update event schema and message producer
2. Add compatibility test for legacy payloads
3. Validate that all consumers deserialize without the removed field
4. Deploy producer change behind a compatibility toggle if required
5. Remove field after consumer updates are complete
EOF
```

---

## Why this is unique

- Generic code tools can rename a field, but they cannot tell you which consumers depend on it.
- Cortex uses graph impact analysis to make contract changes evidence-driven.
- It produces a plan, not just a diff.

---

## Guardrails

- Treat consumers as authoritative. If any consumer is unsure, keep the field until verified.
- Use compatibility tests, not just static graph analysis.
- Document the versioning policy explicitly.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
