# Cortex Hidden Workflow Detector Playbook

This playbook demonstrates how to discover implicit orchestration across services and hidden workflows that lack an explicit orchestrator.

The key insight: **If multiple services are connected through data and event flows, a hidden workflow may be forming.**

---

## User Intent

> “Are services accidentally forming a workflow without an explicit orchestrator?”

This is implicit workflow detection across event and HTTP graphs.

---

## Focus

- BFF calling Service A, then B, then C
- Service A emits event causing B, which calls C
- Multiple services updating related state without a saga/process manager

---

## Outputs

- `implicit-workflows.md`
- `missing-orchestrator-candidates.md`
- `failure-mode-analysis.md`

---

## Phase 1: Discover chained service calls

### Step 1.1: Extract multi-hop service chains

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const chains = edges.filter(e => e.kind === "http" || e.kind === "publish");
fs.writeFileSync("examples/task-service/.cortex/implicit-workflows.json", JSON.stringify(chains, null, 2));
'
```

---

## Phase 2: Identify hidden orchestrators

### Step 2.1: Summarize implicit workflow patterns

```bash
cat > examples/task-service/.cortex/implicit-workflows.md <<'EOF'
# Implicit Workflows

- `BFF -> OrderService -> InventoryService` forms an implicit workflow.
- `OrderService` publishes `OrderPlaced` which indirectly triggers `InventoryService` and `ShippingService`.
- There is no explicit saga or process manager coordinating the overall workflow.
EOF
```

---

## Phase 3: Flag missing orchestrator candidates

### Step 3.1: Record candidates

```bash
cat > examples/task-service/.cortex/missing-orchestrator-candidates.md <<'EOF'
# Missing Orchestrator Candidates

- `OrderService` and `InventoryService` should be coordinated by a workflow manager.
- `PaymentService` and `ShippingService` are currently connected only through events and manual compensations.
EOF
```

---

## Phase 4: Analyze failure modes

### Step 4.1: Document potential failure paths

```bash
cat > examples/task-service/.cortex/failure-mode-analysis.md <<'EOF'
# Failure Mode Analysis

- If `InventoryService` fails after `OrderPlaced`, the order may remain partially processed.
- If `ShippingService` consumes events out of order, dispatch may happen with stale inventory.
- Lack of a centralized workflow makes retry/recovery harder.
EOF
```

---

## Why this is unique

- Cortex detects hidden workflows that are not explicit in code or design docs.
- It identifies when service coupling is effectively a workflow, even without a saga.
- It surfaces operational failure modes from the hidden orchestration.

---

## Guardrails

- Validate discovered workflows with domain experts.
- Do not assume every multi-step path needs an orchestrator; some may be intentionally event-driven.
- Use this playbook to decide whether a workflow manager or clearer contract is needed.
