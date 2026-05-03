# Cortex Observability Readiness Review Playbook

This playbook demonstrates how to assess whether a service is debuggable in production by reviewing entrypoints, workflows, logging, metrics, and tracing.

The key insight: **Observability readiness is a first-class architecture concern, not an afterthought.**

---

## User Intent

> “If this fails in production, can we debug it?”

This is operational maturity analysis for observability.

---

## Focus

- correlation ID propagation
- structured logs
- event IDs
- tenant IDs
- error handling
- metrics
- retry visibility
- dead-letter visibility
- audit trail

---

## Outputs

- `observability-gaps.md`
- `required-log-points.md`
- `recommended-metrics.md`
- `failure-investigation-path.md`

---

## Phase 1: Identify entrypoints and workflows

### Step 1.1: Extract entrypoints

```bash
cat examples/task-service/.cortex/repo_entrypoints.json | jq '.entrypoints | map({id,file,kind})'
```

### Step 1.2: Trace a workflow

```bash
TARGET='typescript:src/domain/task-service.ts:completeTask'
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction forward \
  --max-depth 5 \
  --out examples/task-service/.cortex/observability/workflow.json
```
```

---

## Phase 2: Check logging and correlation

### Step 2.1: Search log instrumentation

```bash
grep -R "logger\.|telemetry\.|traceId\|correlationId" examples/task-service/src --include="*.ts" | head -60
```

### Step 2.2: Document gaps

```bash
cat > examples/task-service/.cortex/observability-gaps.md <<'EOF'
# Observability Gaps

- No correlation ID propagation visible in task completion workflow.
- Event consumers do not log incoming event IDs.
- Error handling paths lack structured error metadata.
EOF
```

---

## Phase 3: Assess metrics and tracing

### Step 3.1: Find metrics usage

```bash
grep -R "metrics\.|counter\.|histogram\.|meter" examples/task-service/src --include="*.ts" | head -60
```

### Step 3.2: Create metric recommendations

```bash
cat > examples/task-service/.cortex/recommended-metrics.md <<'EOF'
# Recommended Metrics

- `task_complete_total` by status
- `task_event_publish_latency_seconds`
- `task_event_consume_errors_total`
- `inventory_projection_lag_seconds`
EOF
```

---

## Phase 4: Build failure investigation path

### Step 4.1: Write an investigation path

```bash
cat > examples/task-service/.cortex/failure-investigation-path.md <<'EOF'
# Failure Investigation Path

1. Start from task completion event ID.
2. Verify event publish succeeded in TaskService logs.
3. Confirm event delivery to subscribers with event ID.
4. Check subscriber error logs and retry metrics.
5. Validate inventory projection status and DLQ contents.
EOF
```

---

## Why this is unique

- Generic tools ignore operational debug ability.
- Cortex connects workflow traces to observable signals.
- It turns observability into remedial design output.

---

## Guardrails

- Validate recommended log points with SRE and product reliability engineers.
- Avoid over-logging; prefer structured, correlated diagnostics.
- Use dead-letter and retry evidence to close the operational loop.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
