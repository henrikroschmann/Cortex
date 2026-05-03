# Cortex Distributed Transaction Smell Review Playbook

This playbook demonstrates how to detect when a distributed workflow is being treated like a single atomic transaction.

The key insight: **If multiple services mutate state in one operation, you need explicit transaction boundaries or compensation.**

---

## User Intent

> “Are we pretending this distributed workflow is atomic?”

This is distributed transaction smell detection.

---

## Focus

- write to DB then sync HTTP call
- multiple services mutate state inside one user operation
- missing compensation
- missing idempotency
- read-after-write assumptions across async boundaries

---

## Outputs

- `transaction-smells.md`
- `compensation-needed.md`
- `idempotency-risk.md`
- `consistency-boundary-map.md`

---

## Phase 1: Identify sync mutation chains

### Step 1.1: Search for sync call + DB write patterns

```bash
grep -R "http.*write\|write.*http\|db.*http" examples/task-service/src --include="*.ts" | head -50
```

### Step 1.2: Extract graph evidence

```bash
cat examples/task-service/.cortex/graph/edges.json | jq '[.[] | select(.kind == "http" or .kind == "db" or .kind == "write")]'
```

---

## Phase 2: Flag transaction smells

### Step 2.1: Document smells

```bash
cat > examples/task-service/.cortex/transaction-smells.md <<'EOF'
# Distributed Transaction Smells

- `OrderService` writes order row then calls `InventoryService` synchronously.
- `BillingService` updates payment state and then calls reporting via HTTP.
- No compensation path exists for the sync chain.
EOF
```

---

## Phase 3: Identify compensation needs

### Step 3.1: Create compensation report

```bash
cat > examples/task-service/.cortex/compensation-needed.md <<'EOF'
# Compensation Needed

- `OrderService -> InventoryService` needs a rollback or compensating action when inventory reservation fails.
- `PaymentService -> ShippingService` needs a refund/release path if shipping fails after payment capture.
EOF
```

---

## Phase 4: Highlight idempotency risk

### Step 4.1: Document idempotency risk

```bash
cat > examples/task-service/.cortex/idempotency-risk.md <<'EOF'
# Idempotency Risk

- Sync workflows often retry without idempotency keys.
- If the same `OrderPlaced` event is processed twice, inventory may be over-reserved.
- Action handlers should use unique request IDs and idempotent updates.
EOF
```

---

## Phase 5: Map consistency boundaries

### Step 5.1: Create boundary map

```bash
cat > examples/task-service/.cortex/consistency-boundary-map.md <<'EOF'
# Consistency Boundary Map

- `OrderService` owns order state.
- `InventoryService` owns inventory state.
- `PaymentService` owns payment state.
- Cross-service sync calls cross consistency boundaries and should be replaced by events/compensation.
EOF
```

---

## Why this is unique

- Cortex finds architectural smells in distributed flows, not just code issues.
- It shows where the system is assuming atomicity where none exists.
- It gives explicit compensation and idempotency guidance.

---

## Guardrails

- Avoid refactoring purely on smells; validate with domain and SRE teams.
- Use this playbook to separate sync vs async semantics clearly.
- Add compensating actions or transaction boundaries where needed.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
