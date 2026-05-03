# Cortex Architecture Contract Compliance Playbook

This playbook demonstrates how to detect architectural violations by turning design rules into executable graph assertions.

The key insight: **Architecture rules are not just diagrams—they can be checked against the repo graph and code relations.**

---

## User Intent

> “Find if this service breaks our predefined architecture.”

This is an architecture compliance check, not a code quality lint.

---

## Focus

- Architecture rules
- Graph traversal
- Evidence-first violations
- Suggested fixes

---

## Output

- `architecture-violations.json`
- `architecture-violation-summary.md`
- `violated-rule-paths.json`
- `architecture-suggested-fixes.md`

---

## Phase 1: Define Architecture Rules

### Example rule set

```json
[
  {
    "id": "no-cross-domain-db-write",
    "description": "Service A must not write Service B tables.",
    "severity": "high",
    "pattern": {
      "source": "service:BillingService",
      "target": "database:Inventory.Stock",
      "edgeKinds": ["write", "sql", "db"]
    },
    "suggested_fix": "Introduce Inventory command or event boundary"
  },
  {
    "id": "no-sync-domain-to-reporting",
    "description": "Core domain must not synchronously depend on reporting service.",
    "severity": "medium",
    "pattern": {
      "source": "layer:domain",
      "target": "service:ReportingService",
      "edgeKinds": ["http", "rpc"]
    },
    "suggested_fix": "Use async event publication instead of direct HTTP orchestration"
  }
]
```

---

## Phase 2: Analyze the Repo Graph

### Step 2.1: Run analysis

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 2.2: Inspect graph edges

```bash
cat examples/task-service/.cortex/graph/edges.json | jq '.[0:20]'
```

---

## Phase 3: Implement Rule Checks

### Step 3.1: Use a rule evaluator

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const rules = JSON.parse(fs.readFileSync("examples/task-service/.cortex/architecture-rules.json", "utf8"));
const violations = [];
for (const rule of rules) {
  for (const edge of edges) {
    const sourceMatch = edge.source.includes(rule.pattern.source.replace("service:", "")) || edge.source.includes(rule.pattern.source.replace("layer:", ""));
    const targetMatch = edge.target.includes(rule.pattern.target.replace("database:", "")) || edge.target.includes(rule.pattern.target.replace("service:", ""));
    if (sourceMatch && targetMatch && rule.pattern.edgeKinds.includes(edge.kind)) {
      violations.push({ rule: rule.id, severity: rule.severity, evidence: [edge], suggested_fix: rule.suggested_fix });
    }
  }
}
fs.writeFileSync("examples/task-service/.cortex/architecture-violations.json", JSON.stringify(violations, null, 2));
console.log(`Found ${violations.length} violations.`);
'
```

### Step 3.2: Review violations

```bash
cat examples/task-service/.cortex/architecture-violations.json | jq '.'
```

---

## Phase 4: Produce Evidence-First Report

### Step 4.1: Create summary markdown

```bash
cat > examples/task-service/.cortex/architecture-violation-summary.md <<'EOF'
# Architecture Contract Compliance Summary

## Findings

- Rule: no-cross-domain-db-write
  - Severity: high
  - Evidence:
    - BillingService.InvoiceWriter -> database:Inventory.Stock
  - Suggested fix: Introduce Inventory command or event boundary

- Rule: no-sync-domain-to-reporting
  - Severity: medium
  - Evidence:
    - Domain service directly calls ReportingService HTTP API
  - Suggested fix: publish domain event instead
EOF
```

### Step 4.2: Save paths for later remediation

```bash
cat > examples/task-service/.cortex/violated-rule-paths.json <<'EOF'
[
  {
    "rule": "no-cross-domain-db-write",
    "path": [
      "src/billing/invoice-writer.ts",
      "src/inventory/db-client.ts"
    ]
  }
]
EOF
```

---

## Phase 5: Turn Violations into Fix Guidance

### Step 5.1: Suggested fixes

```bash
cat > examples/task-service/.cortex/architecture-suggested-fixes.md <<'EOF'
# Suggested Fixes

## no-cross-domain-db-write
- Introduce an Inventory command stream
- Replace direct DB write with event publication
- Add contract tests for the new inventory command

## no-sync-domain-to-reporting
- Convert synchronous HTTP call to async event
- Add a reporting subscriber that consumes the event
- Validate eventual consistency in integration tests
EOF
```

---

## Why this is unique

- Most tools only show code dependencies. Cortex shows them against architectural rules.
- Cortex produces evidence-backed violations, not simply a diff.
- Cortex can connect service-layer patterns to policy statements and ADRs.

---

## Guardrails

- Confirm rule definitions with architects before enforcing automatically.
- Treat violations as evidence, not immediate refactoring orders.
- Distinguish between intended exceptions and real architecture drift.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
