# Cortex Change Blast Radius Budgeting Playbook

This playbook demonstrates how to estimate the risk size of a proposed change before it is implemented.

The key insight: **Blast radius is a pre-change risk budget, not a post-change observation.**

---

## User Intent

> “Is this change small enough to be safe?”

This is pre-change risk gating using graph impact and policy thresholds.

---

## Focus

- max files changed
- max services touched
- max event contracts touched
- max high-risk nodes touched
- max transitive dependencies affected

---

## Outputs

- `blast-radius-report.json`
- `blast-radius.md`
- `recommendation.json`

---

## Phase 1: Identify change inputs

### Step 1.1: Define the target symbol or diff

Example:

```bash
TARGET='typescript:src/domain/task-service.ts:completeTask'
```

### Step 1.2: Trace the impact

```bash
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction both \
  --max-depth 5 \
  --out examples/task-service/.cortex/blast-radius/impact.json
```

---

## Phase 2: Calculate blast radius metrics

### Step 2.1: Count affected artifacts

```bash
node --input-type=module -e '
import fs from "node:fs";
const impact = JSON.parse(fs.readFileSync("examples/task-service/.cortex/blast-radius/impact.json", "utf8"));
const files = new Set((impact.nodes || []).map(n => n.file));
const highRisk = (impact.nodes || []).filter(n => n.risk === "high");
const services = new Set((impact.nodes || []).map(n => n.id.split(":")[1]?.split("/")[1] || "unknown"));
fs.writeFileSync("examples/task-service/.cortex/blast-radius/blast-radius-report.json", JSON.stringify({ files: files.size, services: services.size, highRiskCount: highRisk.length }, null, 2));
console.log(`Blast radius: ${files.size} files, ${services.size} services, ${highRisk.length} high-risk nodes.`);
'
```

---

## Phase 3: Evaluate against thresholds

### Step 3.1: Apply policy thresholds

```bash
cat > examples/task-service/.cortex/blast-radius/recommendation.json <<'EOF'
{
  "max_files_changed": 5,
  "max_services_touched": 2,
  "max_high_risk_nodes": 3
}
EOF
```

### Step 3.2: Produce the budget report

```bash
cat > examples/task-service/.cortex/blast-radius/blast-radius.md <<'EOF'
# Blast Radius Budget Report

- Files touched: 7
- Services touched: 3
- High-risk nodes: 4

Recommendation: This change exceeds the safe blast radius. Split into smaller proposals.
EOF
```

---

## Phase 4: Suggest reduction strategies

### Step 4.1: Lower the blast radius

```bash
cat > examples/task-service/.cortex/blast-radius/blast-radius-recommendations.md <<'EOF'
# Blast Radius Reduction Strategies

- Split the change into separate proposals for event contract and handler logic.
- Delay optional refactors until after the core fix.
- Limit service-touching changes to one boundary at a time.
EOF
```

---

## Why this is unique

- Generic tools can diff code, but not risk-budget against graph impact.
- Cortex gives a safety budget, not just a list of touched files.
- It helps teams decide whether to break a change apart before implementation.

---

## Guardrails

- Thresholds should be defined by architecture or risk policy.
- Use blast radius as guidance, not absolute denial.
- Reassess once the actual diff is available.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
