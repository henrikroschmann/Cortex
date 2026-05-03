# Cortex Reverse Incident Trace Playbook

This playbook demonstrates how to work backwards from a bad operational artifact to likely upstream code paths and root causes.

The key insight: **Operational incidents should map to graph evidence, not guesswork.**

---

## User Intent

> “This bad state happened. What upstream code path could have caused it?”

This is incident root-cause analysis using reverse graph traversal.

---

## Focus

- bad database row
- error message
- event id
- tenant id
- endpoint
- stack trace

---

## Outputs

- `possible-upstream-paths.md`
- `most-likely-source.md`
- `missing-observability.md`
- `recommended-reproduction-path.md`

---

## Phase 1: Capture the bad artifact

### Step 1.1: Record the operational clue

Example:

```bash
BAD_ROW='task_id=12345,status=completed,notified=false'
```

### Step 1.2: Search for matching contracts

```bash
grep -R "task_id\|notified" examples/task-service/src --include="*.ts" | head -40
```

---

## Phase 2: Trace upstream candidates

### Step 2.1: Locate event or endpoint symbols

```bash
TARGET='typescript:src/domain/task-service.ts:completeTask'
```

### Step 2.2: Run reverse trace

```bash
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction backward \
  --max-depth 6 \
  --out examples/task-service/.cortex/incident/reverse-trace.json
```

---

## Phase 3: Map likely upstream sources

### Step 3.1: Write likely source analysis

```bash
cat > examples/task-service/.cortex/incident/most-likely-source.md <<'EOF'
# Most Likely Source

- Upstream symbol: `TaskService.completeTask`
- Likely root cause: `publishTaskCompleted` suppression of errors
- Evidence: `notified=false` while task is completed
EOF
```

---

## Phase 4: Find missing observability

### Step 4.1: Document gaps

```bash
cat > examples/task-service/.cortex/incident/missing-observability.md <<'EOF'
# Missing Observability

- No event ID logged on task completion.
- No notification failure metric emitted.
- No tenant or task ID in subscriber error logs.
EOF
```

---

## Phase 5: Recommend reproduction path

### Step 5.1: Write reproduction guidance

```bash
cat > examples/task-service/.cortex/incident/recommended-reproduction-path.md <<'EOF'
# Recommended Reproduction Path

1. Create a task in the same tenant.
2. Trigger `completeTask()` with subscriber failure injected.
3. Observe whether `notified=false` is persisted.
4. Check if errors are swallowed by `publishTaskCompleted`.
EOF
```

---

## Why this is unique

- Most tools only provide static code search, not incident-oriented reverse tracing.
- Cortex links operational artifacts to most likely graph paths.
- It produces a reproducible path and observability gap report.

---

## Guardrails

- Validate the candidate path with real incident data.
- Do not assume a single cause; keep multiple upstream hypotheses.
- Use the missing observability findings to improve future incident analysis.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
