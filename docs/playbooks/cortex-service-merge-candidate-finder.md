# Cortex Service Merge Candidate Finder Playbook

This playbook demonstrates how to identify service owners and feature clusters that are strong candidates for merging.

The key insight: **High coupling plus duplicated capability intent means a service merge may reduce complexity.**

---

## User Intent

> “Which services should I consider merging to reduce service friction?”

This is service merge candidate analysis.

---

## Focus

- tightly coupled services
- duplicated capabilities across services
- high-cross-service latency paths
- overlapping ownership
- redundant contracts

---

## Outputs

- `merge-candidates.md`
- `coupling-summary.json`
- `tradeoff-analysis.md`

---

## Phase 1: Find high-coupling services

### Step 1.1: Extract cross-service edges

```bash
cat examples/task-service/.cortex/graph/edges.json | jq '[.[] | select(.source | contains("Service") and .target | contains("Service"))]' > examples/task-service/.cortex/coupling-summary.json
```

---

## Phase 2: Identify duplicate or overlapping capabilities

### Step 2.1: Compare service role signatures

```bash
node --input-type=module -e '
import fs from "node:fs";
const services = JSON.parse(fs.readFileSync("examples/task-service/.cortex/service-signatures.json", "utf8"));
const duplicates = services.filter(s => s.capabilities.length > 1 && s.sharedWith.length > 0);
fs.writeFileSync("examples/task-service/.cortex/merge-candidates.json", JSON.stringify(duplicates, null, 2));
'
```

---

## Phase 3: Write merge candidate report

### Step 3.1: Document merge candidates

```bash
cat > examples/task-service/.cortex/merge-candidates.md <<'EOF'
# Service Merge Candidates

- `TaskService` and `NotificationService` share task lifecycle concerns and duplicate notification logic.
- `OrderService` and `BillingService` have tightly coupled state transitions and may benefit from a combined boundary.
EOF
```

---

## Phase 4: Analyze tradeoffs

### Step 4.1: Create a tradeoff summary

```bash
cat > examples/task-service/.cortex/tradeoff-analysis.md <<'EOF'
# Tradeoff Analysis

- Merge reduces runtime coupling and contract churn.
- Merge increases service size and may require ownership alignment.
- Merge candidate must preserve clear internal modularity and deployment safety.
EOF
```

---

## Why this is unique

- Cortex uses actual coupling and capability overlap to find merge candidates.
- It provides evidence-based rationale rather than gut feel.
- It surfaces both benefits and risks of merging.

---

## Guardrails

- Validate merge candidates with product, operations, and team ownership.
- Ensure the merged service still preserves coherent boundaries.
- Use merge only when the coupling cost exceeds the cost of maintaining separate services.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
