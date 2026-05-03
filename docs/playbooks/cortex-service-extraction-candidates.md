# Cortex Service Extraction Candidates Playbook

This playbook demonstrates how to identify parts of a service that are good candidates for extraction into a separate service.

The key insight: **Extraction candidates are cohesive clusters with low external coupling and clear domain boundaries.**

---

## User Intent

> “Which part of this service wants to become its own service?”

This is service modularization discovery using graph clustering and ownership signals.

---

## Focus

- high internal cohesion
- low external coupling
- distinct data ownership
- separate entrypoints
- separate test cluster
- distinct event contracts

---

## Outputs

- `service-extraction-candidates.md`
- `candidate-boundaries.json`
- `migration-stages.md`
- `risks.md`

---

## Phase 1: Identify strongly cohesive clusters

### Step 1.1: Find internal edge density

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const clusters = {};
edges.forEach(e => {
  const s = e.source.split(":")[1]?.split("/")[1] || "unknown";
  const t = e.target.split(":")[1]?.split("/")[1] || "unknown";
  if (s === t) clusters[s] = (clusters[s] || 0) + 1;
});
fs.writeFileSync("examples/task-service/.cortex/candidate-boundaries.json", JSON.stringify(clusters, null, 2));
console.log(clusters);
'
```

### Step 1.2: Flag low-coupling modules

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const coupling = {};
edges.forEach(e => {
  const s = e.source.split(":")[1]?.split("/")[1] || "unknown";
  const t = e.target.split(":")[1]?.split("/")[1] || "unknown";
  if (s !== t) {
    coupling[s] = (coupling[s] || 0) + 1;
    coupling[t] = (coupling[t] || 0) + 1;
  }
});
fs.writeFileSync("examples/task-service/.cortex/service-extraction-coupling.json", JSON.stringify(coupling, null, 2));
console.log(coupling);
'
```

---

## Phase 2: Candidate boundary summary

### Step 2.1: Write candidate boundaries

```bash
cat > examples/task-service/.cortex/service-extraction-candidates.md <<'EOF'
# Service Extraction Candidates

## Candidate 1: Inventory projection cluster
- High internal cohesion around inventory events and projection updates
- Low external coupling except through DeviceUpdated event
- Distinct data ownership and separate tests

## Candidate 2: Reporting projection cluster
- Owns reporting-related data and format
- Receives events, does not expose command APIs
- Good candidate for separate reporting service or projection service
EOF
```

---

## Phase 3: Define migration stages

### Step 3.1: Write migration stages

```bash
cat > examples/task-service/.cortex/migration-stages.md <<'EOF'
# Migration Stages

1. Extract the Inventory projection code and event handlers into a new service.
2. Introduce a compatibility event contract and contract tests.
3. Split database ownership so Inventory writes its own projection table.
4. Migrate consumers to the new service.
5. Remove legacy shared projection logic.
EOF
```

---

## Phase 4: Document risks

### Step 4.1: Write risk assessment

```bash
cat > examples/task-service/.cortex/risks.md <<'EOF'
# Extraction Risks

- Risk: duplicated event handling during migration
- Risk: inconsistent projection state while both services exist
- Risk: missing contract tests for extracted service
- Mitigation: use compatibility layer and feature flag rollout
EOF
```

---

## Why this is unique

- Cortex identifies extraction candidates using graph cohesion and service boundary signals.
- It is not just a code refactoring suggestion; it is a candidate service architecture.
- It produces a migration staging plan, not just a diff.

---

## Guardrails

- Confirm candidate boundaries with domain experts.
- Use a compatibility layer for in-flight data and event contracts.
- Keep the migration staged and observable.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
