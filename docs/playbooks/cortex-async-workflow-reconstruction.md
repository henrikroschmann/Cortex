# Cortex Async Workflow Reconstruction Playbook

This playbook demonstrates how to reconstruct the actual distributed workflow after a command, event, or API call.

The key insight: **Cortex can trace the runtime flow from a command/event into downstream side effects and consumers.**

---

## User Intent

> “What actually happens after this command/event/API call?”

This is distributed workflow reconstruction, not just local control flow.

---

## Focus

- Forward graph tracing across handlers
- Event publication and consumption
- Side effects
- Retry and idempotency risks
- Failure points

---

## Outputs

- `workflow-sequence.md`
- `mermaid-sequence.md`
- `side-effects.json`
- `failure-points.md`
- `retry-idempotency-risk.md`

---

## Phase 1: Choose a starting point

### Step 1.1: Pick a command/event symbol

Example:

```bash
TARGET='typescript:src/domain/task-service.ts:completeTask'
```

### Step 1.2: Run forward trace

```bash
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction forward \
  --max-depth 6 \
  --out examples/task-service/.cortex/workflow/forward-trace.json
```

### Step 1.3: Inspect the trace

```bash
cat examples/task-service/.cortex/workflow/forward-trace.json | jq '.'
```

---

## Phase 2: Extract the workflow steps

### Step 2.1: Build a sequence description

```bash
cat > examples/task-service/.cortex/workflow-sequence.md <<'EOF'
# Async Workflow Sequence

1. `completeTask()` is invoked by TaskController
2. `TaskService.completeTask()` validates business rules
3. `TaskService` publishes `TaskCompleted` event
4. `SubscriberService` consumes `TaskCompleted`
5. `AnalyticsService` consumes `TaskCompleted`
6. `InventoryService` updates projection
EOF
```

### Step 2.2: Create Mermaid diagram

```bash
cat > examples/task-service/.cortex/mermaid-sequence.md <<'EOF'
sequenceDiagram
  participant Client as Caller
  participant TaskSvc as TaskService
  participant EventBus as EventBus
  participant Subscriber as SubscriberService
  participant Analytics as AnalyticsService

  Client->>TaskSvc: completeTask()
  TaskSvc->>EventBus: publish TaskCompleted
  EventBus-->>Subscriber: deliver TaskCompleted
  EventBus-->>Analytics: deliver TaskCompleted
  Subscriber-->>Inventory: update projection
EOF
```

---

## Phase 3: Identify side effects and failure points

### Step 3.1: Extract side-effect nodes

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const effects = edges.filter(e => ["write","publish","http","db"].includes(e.kind));
fs.writeFileSync("examples/task-service/.cortex/side-effects.json", JSON.stringify(effects, null, 2));
console.log(`Captured ${effects.length} side effects.`);
'
```

### Step 3.2: Create failure-point analysis

```bash
cat > examples/task-service/.cortex/failure-points.md <<'EOF'
# Failure Points

- Event publication may fail if EventBus is unavailable
- Subscriber processing may fail if payload schema differs
- Inventory projection update may fail due to DB constraint
- `completeTask()` may swallow errors if not propagated correctly
EOF
```

---

## Phase 4: Assess retry and idempotency risks

### Step 4.1: Identify retry paths

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const retryEdges = edges.filter(e => e.kind === "retry" || e.target.includes("retry") || e.source.includes("retry"));
fs.writeFileSync("examples/task-service/.cortex/retry-idempotency-risk.md", `# Retry and Idempotency Risk\n\n${JSON.stringify(retryEdges, null, 2)}`);
console.log(`Wrote retry risk document.`);
'
```

### Step 4.2: Document idempotency risks

```bash
cat >> examples/task-service/.cortex/retry-idempotency-risk.md <<'EOF'

## Key risks

- If the same event is delivered twice, is the projection update idempotent?
- Does the subscriber use `taskId` as a dedup key?
- Are side effects executed before event acknowledgements?
EOF
```

---

## Why this is unique

- Normal tools can show a single handler but not the distributed follow-through.
- Cortex can connect a command/event to the actual downstream services and projections.
- It surfaces failure points and retry risk rather than only control flow.

---

## Guardrails

- Validate the reconstructed workflow with domain experts.
- Distinguish intentional async handoffs from accidental hidden orchestration.
- Use the workflow output to improve observability and test coverage.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
