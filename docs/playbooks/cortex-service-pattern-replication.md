# Cortex Service Pattern Replication Playbook

This playbook demonstrates how to create a new service by extracting the architecture and engineering intent from a proven reference service.

The key insight: **Cortex copies architectural intent, not accidental legacy.**

---

## User Intent

> “Create a new service, using Service X as inspiration.”

This is not a code clone. It is a controlled creation of a new service blueprint based on a reference implementation, with explicit separation of reusable patterns, domain-specific behavior, and legacy noise.

---

## Focus

- Service boundaries
- Entrypoints
- Handlers
- DTO/contracts
- Config shape
- Test structure
- Event/http integration style
- Naming conventions
- Observability patterns
- Error handling
- Deployment assumptions

---

## Outputs

- `new-service-plan.md`
- `service-skeleton.patch`
- `contract-map.json`
- `test-plan.md`
- `architecture-delta.md`

---

## Phase 1: Analyze the Reference Service

### Step 1.1: Run Cortex analyze on the reference service

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Extract the service footprint

```bash
cat examples/task-service/.cortex/repo_entrypoints.json | jq '.entrypoints | map({id,file,kind,visibility,dependents})'
```

### Step 1.3: Extract architectural boundaries

```bash
node --input-type=module -e '
import fs from "node:fs";
const rels = JSON.parse(fs.readFileSync("examples/task-service/.cortex/repo_relations.json", "utf8"));
const edges = rels.filter(r => r.kind === "depends" || r.kind === "call" || r.kind === "publish");
const byDir = {};
edges.forEach(e => {
  const source = e.source.split(":")[1] || "";
  const target = e.target.split(":")[1] || "";
  const sourceModule = source.split("/")[1] || "root";
  const targetModule = target.split("/")[1] || "root";
  if (!byDir[sourceModule]) byDir[sourceModule] = new Set();
  byDir[sourceModule].add(targetModule);
});
Object.entries(byDir).forEach(([module, deps]) => {
  console.log(`${module}: ${Array.from(deps).join(", ")}`);
});
'
```

**Why:** This reveals service-style boundaries such as domain, infrastructure, handlers, and controllers.

---

## Phase 2: Extract Patterns and Intent

### Step 2.1: Identify event/http integration style

```bash
grep -R "publish\|emit\|subscribe\|http" examples/task-service/src --include="*.ts" | head -50
```

### Step 2.2: Map DTO/contract shape

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const dtos = nodes.filter(n => n.kind === "type" || n.kind === "interface" || n.kind === "class");
console.log(dtos.map(d => `${d.id} (${d.file})`).join("\n"));
'
```

### Step 2.3: Capture observability and error handling patterns

```bash
grep -R "logger\.|telemetry\.|metrics\.|try \| catch" examples/task-service/src --include="*.ts" | head -80
```

### Step 2.4: Create the pattern extraction summary

```bash
cat > examples/task-service/.cortex/service-pattern-summary.md <<'EOF'
# Service Pattern Summary

- Public API surface: controllers + handlers under src/application
- Domain model: src/domain with DTOs and events
- Event strategy: synchronous TaskCompleted publish + subscriber pattern
- HTTP style: REST controllers mapping to task workflow handlers
- Test structure: unit tests under src/tests + integration tests for event flow
- Observability: logger.{info,error} + structured metadata
- Config: environment-driven feature flags and queue/topic names
- Error handling: try/catch with error translation at service boundary
EOF
```

---

## Phase 3: Separate Reusable Pattern from Legacy

### Step 3.1: Identify reusable architecture

Reusable patterns are typically:
- Event payload schemas
- Handler structure
- Request/response contracts
- Error wrapper conventions
- Observability metadata fields
- Deployment assumptions (queue/topic names, env vars)

### Step 3.2: Identify accidental legacy

Accidental legacy is typically:
- hard-coded hostnames or credentials
- payload fields named for old UIs
- one-off feature toggles baked into event names
- service-specific exception classes that do not belong in a new blueprint

### Step 3.3: Document domain-specific behavior

```bash
cat > examples/task-service/.cortex/service-pattern-classification.md <<'EOF'
# Service Pattern Classification

## Reusable pattern
- Task lifecycle event pattern
- Controller → handler → domain service flow
- Request validation and DTO construction
- Event publisher abstraction

## Domain specific
- TaskCompleted versus TaskFailed semantics
- Subscriber contract for external systems
- Task assignment business rules

## Legacy / not for copy
- `LegacyComputerId` field in event payloads
- `legacyTaskStore.writeLegacyIndex()`
- `featureToggle.taskNotifications.v1`
EOF
```

---

## Phase 4: Generate the New Service Blueprint

### Step 4.1: Create `new-service-plan.md`

```bash
cat > examples/task-service/.cortex/new-service-plan.md <<'EOF'
# New Service Plan

## Goal
Create a new service using the reference service as architecture inspiration.

## Proposed boundary
- Public API: REST + message input
- Domain logic: ownership, lifecycle, events
- Delivery model: event-driven with command + event contracts
- Observability: structured logs, correlation IDs, metrics

## Reuse
- Service boundary pattern
- Handler and controller structure
- Payload contract naming conventions
- Event publish/subscribe shape
- Test structure with unit + integration tests

## Avoid
- Domain-specific field names
- legacy event payload fields
- hard-coded host config

EOF
```

### Step 4.2: Create the service skeleton patch

```bash
cat > examples/task-service/.cortex/service-skeleton.patch <<'EOF'
--- /dev/null
+++ b/new-service/src/README.md
@@
+# NewService
+
+## Architecture
+
+- API controllers under src/api
+ - Command handlers under src/commands
+ - Domain model under src/domain
+ - Event publishers under src/events
+
EOF
```

### Step 4.3: Create a contract map

```bash
cat > examples/task-service/.cortex/contract-map.json <<'EOF'
{
  "commands": ["CreateTask", "CompleteTask", "FailTask"],
  "events": ["TaskCompleted", "TaskFailed"],
  "contracts": ["TaskDto", "TaskCreatedDto", "TaskFailedDto"],
  "observability": ["correlationId", "tenantId", "timestamp"]
}
EOF
```

### Step 4.4: Create the test plan

```bash
cat > examples/task-service/.cortex/test-plan.md <<'EOF'
# Test Plan

## Unit tests
- command handler logic
- event payload validation
- error translation

## Integration tests
- REST request flows to command handlers
- event publish + subscriber semantics
- critical error paths + retry behavior

## Contract tests
- event schema contract compatibility
- consumer contract expectations
EOF
```

### Step 4.5: Create the architecture delta

```bash
cat > examples/task-service/.cortex/architecture-delta.md <<'EOF'
# Architecture Delta

## Reference service
- Single service with REST + domain events
- Domain events are synchronous and external-facing
- Error handling is local to the service boundary

## New service blueprint
- Same layered structure
- Event contract shape reused
- Explicit internal/external boundary separation
- New service must not inherit legacy UI fields
EOF
```
``