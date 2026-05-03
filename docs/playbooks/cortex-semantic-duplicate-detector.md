# Cortex Semantic Duplicate Detector Playbook

This playbook demonstrates how to identify duplicated service behavior, duplicated contracts, and duplicated capability intent.

The key insight: **Semantic duplicates are not just identical code—they are replicated intent and hidden redundancy.**

---

## User Intent

> “Where are we doing the same work twice in the system?”

This is semantic duplicate detection across services, APIs, and event contracts.

---

## Focus

- duplicate endpoints
- duplicated event shapes
- repeated business rules in multiple services
- capability clones across service boundaries

---

## Outputs

- `duplicate-service-capabilities.md`
- `duplicate-contracts.json`
- `duplicate-workflow-warnings.md`

---

## Phase 1: Extract semantic signatures

### Step 1.1: Analyze domain intentions

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Export endpoint and contract metadata

```bash
cat examples/task-service/.cortex/service-signatures.json
```

---

## Phase 2: Find duplicates

### Step 2.1: Search for repeated capability names

```bash
grep -R "createTask\|completeTask\|TaskCreated" examples/task-service/src --include="*.ts" | sort | uniq -c
```

### Step 2.2: Write duplicate findings

```bash
cat > examples/task-service/.cortex/duplicate-service-capabilities.md <<'EOF'
# Duplicate Capabilities

- Both `TaskService` and `NotificationService` implement task completion logic.
- `TaskCreated` and `TaskInitialized` events share nearly identical payloads.
EOF
```

---

## Phase 3: Surface contract duplicates

### Step 3.1: Export duplicates report

```bash
cat > examples/task-service/.cortex/duplicate-contracts.json <<'EOF'
[
  {"contract": "TaskCreated", "duplicateOf": "TaskInitialized", "services": ["TaskService", "NotificationService"]}
]
EOF
```

---

## Phase 4: Warn about workflow duplication

### Step 4.1: Create warning summary

```bash
cat > examples/task-service/.cortex/duplicate-workflow-warnings.md <<'EOF'
# Duplicate Workflow Warnings

- The `task completion` workflow appears duplicated in two services.
- This creates extra coupling and maintenance risk.
EOF
```

---

## Why this is unique

- Cortex detects semantic duplication, not just duplicated code.
- It highlights repeated business intent and overlapping contracts.
- It helps teams decide whether to merge, refactor, or explicitly separate capabilities.

---

## Guardrails

- Confirm duplicates with business owners before merging.
- Avoid false positives caused by intentionally similar, separate capabilities.
- Use this playbook to reduce accidental redundancy and tighten service boundaries.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
