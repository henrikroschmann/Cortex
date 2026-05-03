# Cortex Cross-Service Migration Planner Playbook

This playbook demonstrates how to plan an incremental migration of responsibility from one service to another safely.

The key insight: **Migration is a staged compatibility game, not a single cutover.**

---

## User Intent

> “How do we move this responsibility from Service A to Service B safely?”

This is migration planning for cross-service responsibility transfer.

---

## Focus

- migration stages
- compatibility layer
- events/contracts affected
- temporary duplication plan
- rollback strategy
- verification matrix

---

## Outputs

- `migration-stages.md`
- `compatibility-layer.md`
- `contracts-affected.json`
- `rollback-strategy.md`
- `verification-matrix.md`

---

## Phase 1: Define the migration scope

### Step 1.1: Choose the responsibility

Example: move task notification handling from TaskService to NotificationService

### Step 1.2: Trace impacted boundaries

```bash
TARGET='typescript:src/domain/task-service.ts:publishTaskCompleted'
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction both \
  --max-depth 5 \
  --out examples/task-service/.cortex/migration/impact.json
```

---

## Phase 2: Identify contracts and affected services

### Step 2.1: Extract event/contract edges

```bash
cat examples/task-service/.cortex/graph/edges.json | jq '[.[] | select(.kind == "publish" or .kind == "consume" or .kind == "contract")][0:50]'
```

### Step 2.2: Save affected contracts

```bash
cat > examples/task-service/.cortex/migration/contracts-affected.json <<'EOF'
{
  "commandContracts": ["NotifyTaskCommand"],
  "eventContracts": ["TaskCompleted", "TaskFailed"],
  "sharedDTOs": ["TaskDto", "NotificationDto"]
}
EOF
```

---

## Phase 3: Plan migration stages

### Step 3.1: Write staged migration

```bash
cat > examples/task-service/.cortex/migration/migration-stages.md <<'EOF'
# Migration Stages

1. Add NotificationService as a new consumer of TaskCompleted.
2. Keep TaskService publishing TaskCompleted and NotificationService handling notification.
3. Introduce a compatibility command interface for TaskService to delegate notification decisions.
4. Move business logic and state ownership gradually to NotificationService.
5. Remove notification logic from TaskService once all consumers are migrated.
EOF
```

---

## Phase 4: Define compatibility layer

### Step 4.1: Document compatibility approach

```bash
cat > examples/task-service/.cortex/migration/compatibility-layer.md <<'EOF'
# Compatibility Layer

- Use TaskCompleted event as the migration boundary.
- NotificationService consumes TaskCompleted and performs notifications.
- Keep TaskService behavior unchanged until NotificationService is validated.
- Add feature flag guard for new NotificationService behavior.
EOF
```

---

## Phase 5: Write rollback strategy

### Step 5.1: Create rollback plan

```bash
cat > examples/task-service/.cortex/migration/rollback-strategy.md <<'EOF'
# Rollback Strategy

- If NotificationService fails, revert to TaskService notification path.
- Maintain the old notification path in TaskService until the migration is confirmed.
- Use feature flag rollout to switch back quickly.
EOF
```

---

## Phase 6: Build verification matrix

### Step 6.1: Create verification matrix

```bash
cat > examples/task-service/.cortex/migration/verification-matrix.md <<'EOF'
# Verification Matrix

| Stage | Validation | Test |
|-------|------------|------|
| 1 | NotificationService receives TaskCompleted | integration test |
| 2 | TaskService still publishes TaskCompleted | contract test |
| 3 | NotificationService becomes primary handler | end-to-end test |
| 4 | old path removed safely | regression test |
EOF
```

---

## Why this is unique

- Generic tools can move code, but not design a safe cross-service migration.
- Cortex uses graph diff and contract tracing to plan stages.
- It creates a compatibility and rollback strategy, not just a refactor.

---

## Guardrails

- Keep the old path intact until the new service is fully validated.
- Monitor contract compatibility and consumer behavior closely.
- Use the verification matrix to make go/no-go decisions.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
