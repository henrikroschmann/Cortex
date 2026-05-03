# Cortex Eventual Consistency Risk Review Playbook

This playbook demonstrates how to assess risk in async flows and identify where eventual consistency can cause incorrect behavior.

The key insight: **Async systems require explicit risk analysis for ordering, idempotency, and retries.**

---

## User Intent

> “Where can this async flow go inconsistent?”

This is async consistency risk analysis.

---

## Focus

- duplicate events
- out-of-order events
- missing idempotency keys
- partial failure
- retry storms
- DLQ paths
- stale projections
- read-after-write expectations

---

## Outputs

- `consistency-risk-report.md`
- `idempotency-checklist.md`
- `required-tests.md`
- `repair-suggestions.md`

---

## Phase 1: Identify async flow boundaries

### Step 1.1: Extract event publish/consume edges

```bash
cat examples/task-service/.cortex/graph/edges.json | jq '[.[] | select(.kind == "publish" or .kind == "consume")]'
```

### Step 1.2: Locate retry and DLQ paths

```bash
grep -R "retry\|DLQ\|dead-letter" examples/task-service/src --include="*.ts" | head -40
```

---

## Phase 2: Analyze idempotency exposure

### Step 2.1: Find idempotency keys

```bash
grep -R "idempotent\|requestId\|eventId\|dedup" examples/task-service/src --include="*.ts" | head -40
```

### Step 2.2: Create idempotency checklist

```bash
cat > examples/task-service/.cortex/idempotency-checklist.md <<'EOF'
# Idempotency Checklist

- Event consumers use eventId or taskId for deduplication.
- Side effects are guarded by idempotent updates.
- Retries do not write duplicate state.
EOF
```

---

## Phase 3: Score consistency risk

### Step 3.1: Write risk report

```bash
cat > examples/task-service/.cortex/consistency-risk-report.md <<'EOF'
# Eventual Consistency Risk Report

## Risks

- `TaskCompleted` may be delivered twice without dedup safeguards.
- Inventory projection update may be stale if event ordering is not preserved.
- Retry paths do not appear to include DLQ handling.
- Read-after-write behavior may be assumed by the UI.
EOF
```

---

## Phase 4: Specify required tests

### Step 4.1: Write test requirements

```bash
cat > examples/task-service/.cortex/required-tests.md <<'EOF'
# Required Tests

- Duplicate `TaskCompleted` delivery should not duplicate projections.
- Out-of-order event delivery should not corrupt state.
- Retry storm simulation should not overwhelm the consumer.
- Projection staleness should be detectable and recoverable.
EOF
```

---

## Phase 5: Recommend repairs

### Step 5.1: Write repair suggestions

```bash
cat > examples/task-service/.cortex/repair-suggestions.md <<'EOF'
# Repair Suggestions

- Add explicit idempotency keys to all async events.
- Ensure DLQ and retry backoff exist for event consumers.
- Design projections to tolerate out-of-order events.
- Document read-after-write expectations in consumer contracts.
EOF
```

---

## Why this is unique

- Generic tools do not usually reason about eventual consistency risk.
- Cortex uses event graph and retry signals to make async risk visible.
- It produces an operational risk report, not just structural analysis.

---

## Guardrails

- Validate async behavior with integration or chaos tests.
- Do not assume event ordering unless explicitly guaranteed.
- Keep idempotency requirements clear and visible to consumers.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
