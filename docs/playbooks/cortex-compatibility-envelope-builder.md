# Cortex Compatibility Envelope Builder Playbook

This playbook demonstrates how to build a compatibility envelope for APIs, messages, and service contracts.

The key insight: **Compatibility envelopes make safe evolution visible and enforce boundary stability.**

---

## User Intent

> “How can I evolve this contract safely over time?”

This is compatibility envelope construction for API/event contract versioning.

---

## Focus

- schema changes
- event contract shape evolution
- backward compatibility rules
- forward compatibility constraints
- compatibility gates

---

## Outputs

- `compatibility-envelope.md`
- `contract-change-rules.md`
- `backward-compatibility-audit.json`
- `forward-compatibility-audit.json`

---

## Phase 1: Gather contract surfaces

### Step 1.1: Extract APIs and events

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Export contract files

```bash
cat examples/task-service/.cortex/contracts/*.json > examples/task-service/.cortex/all-contracts.json
```

---

## Phase 2: Build the compatibility envelope

### Step 2.1: Summarize supported versions

```bash
cat > examples/task-service/.cortex/compatibility-envelope.md <<'EOF'
# Compatibility Envelope

- `TaskCreated` events support optional `priority` and preserve older consumers.
- `TaskService` HTTP APIs accept both `taskId` and `task_id` for backward compatibility.
- Consumers are classified into `strict` and `lenient` compatibility groups.
EOF
```

---

## Phase 3: Document change rules

### Step 3.1: Define compatibility rules

```bash
cat > examples/task-service/.cortex/contract-change-rules.md <<'EOF'
# Contract Change Rules

- Add new fields as optional.
- Do not remove fields used by at least one active consumer.
- Introduce new event versions rather than mutate existing ones when semantics change.
EOF
```

---

## Phase 4: Audit backward and forward compatibility

### Step 4.1: Create audit reports

```bash
cat > examples/task-service/.cortex/backward-compatibility-audit.json <<'EOF'
{
  "TaskCreated": {"backwardCompatible": true, "notes": "Added optional field `priority`."}
}
EOF
```

```bash
cat > examples/task-service/.cortex/forward-compatibility-audit.json <<'EOF'
{
  "TaskCreated": {"forwardCompatible": true, "notes": "Existing consumers ignore unknown fields."}
}
EOF
```

---

## Why this is unique

- Cortex codifies compatibility analysis as a playbook artifact.
- It links contract evolution to actual consumer and producer graphs.
- It produces rule-based guidance for safe evolution.

---

## Guardrails

- Validate compatibility assumptions with consumer teams.
- Keep the envelope updated as consumers are added or removed.
- Use compatibility audits before releasing contract changes.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
