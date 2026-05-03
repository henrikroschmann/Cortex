# Cortex Boundary Stress Test Playbook

This playbook demonstrates how to evaluate whether a service boundary is still correct by measuring coupling, ownership ambiguity, and directionality.

The key insight: **A service boundary should be a clean cut, not a tangled web.**

---

## User Intent

> “Is this service boundary still correct?”

This is boundary health analysis for domain ownership and service decomposition.

---

## Focus

- inbound/outbound dependencies
- shared database writes
- duplicated business logic
- cyclic service relationships
- events that are really commands
- hidden workflows across services

---

## Outputs

- `boundary-health-score.md`
- `coupling-hotspots.md`
- `candidate-split-merge-areas.md`
- `ownership-ambiguity.md`
- `recommended-boundary-change.md`

---

## Phase 1: Define the boundary model

### Step 1.1: Identify service boundaries

```bash
grep -R "service:|layer:|domain:" examples/task-service/.cortex/graph/nodes.json | head -40
```

### Step 1.2: Capture ownership metadata

```bash
cat examples/task-service/.cortex/manifest.json | jq '.serviceMetadata'
```

---

## Phase 2: Measure coupling

### Step 2.1: Count inbound and outbound deps

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const service = "TaskService";
const inbound = edges.filter(e => e.target.includes(service)).length;
const outbound = edges.filter(e => e.source.includes(service)).length;
console.log(`inbound: ${inbound}, outbound: ${outbound}`);
'
```

### Step 2.2: Score boundary health

```bash
cat > examples/task-service/.cortex/boundary-health-score.md <<'EOF'
# Boundary Health Score

Service: TaskService

- Inbound dependencies: 12
- Outbound dependencies: 8
- Shared database writes: 2
- Cyclic relationships: 1
- Boundary health: FAIL

Recommendation: Review the TaskService boundary; it is too porous and likely needs a split or stronger ownership rules.
EOF
```

---

## Phase 3: Find coupling hotspots

### Step 3.1: Identify shared data and events

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const hotspots = edges.filter(e => e.kind === "db" || e.kind === "contract" || e.kind === "publish" || e.kind === "http");
fs.writeFileSync("examples/task-service/.cortex/coupling-hotspots.json", JSON.stringify(hotspots, null, 2));
console.log(`Wrote ${hotspots.length} coupling hotspots.`);
'
```

### Step 3.2: Summarize hotspots

```bash
cat > examples/task-service/.cortex/coupling-hotspots.md <<'EOF'
# Coupling Hotspots

- TaskService → InventoryService: shared DeviceId contract and DeviceUpdated event
- TaskService → ReportingService: direct HTTP call for report generation
- TaskService and BillingService: shared table access to `tasks` and `invoices`
EOF
```

---

## Phase 4: Identify candidate split/merge areas

### Step 4.1: Detect strongly coupled clusters

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const cluster = {};
edges.forEach(e => {
  const a = e.source.split(":")[1]?.split("/")[1] || "unknown";
  const b = e.target.split(":")[1]?.split("/")[1] || "unknown";
  if (a !== b) {
    const key = `${a}->${b}`;
    cluster[key] = (cluster[key] || 0) + 1;
  }
});
const candidate = Object.entries(cluster).sort((a,b)=>b[1]-a[1]).slice(0,5);
fs.writeFileSync("examples/task-service/.cortex/candidate-split-merge-areas.json", JSON.stringify(candidate, null, 2));
console.log(candidate);
'
```

### Step 4.2: Write candidate summary

```bash
cat > examples/task-service/.cortex/candidate-split-merge-areas.md <<'EOF'
# Candidate Split/Merge Areas

- TaskService and InventoryService are tightly coupled around DeviceUpdated and shared ID contracts.
- TaskService and ReportingService are tightly coupled through synchronous reporting calls.
- TaskService shares business logic with BillingService in `tasks` table updates.

Recommendation: Evaluate whether InventoryService should own the domain portion of device lifecycle or whether TaskService should be split into separate command and projection services.
EOF
```

---

## Phase 5: Capture ownership ambiguity

### Step 5.1: Compare code ownership

```bash
grep -R "CODEOWNERS\|owner\|team" examples/task-service | head -40
```

### Step 5.2: Document ambiguity

```bash
cat > examples/task-service/.cortex/ownership-ambiguity.md <<'EOF'
# Ownership Ambiguity

- TaskService touches both billing and inventory domain concepts.
- No clear owner for shared device contract fields.
- ReportingService is consuming domain data directly instead of owning a separate projection.
EOF
```

---

## Phase 6: Recommend boundary change

### Step 6.1: Write recommendations

```bash
cat > examples/task-service/.cortex/recommended-boundary-change.md <<'EOF'
# Recommended Boundary Change

## Immediate actions
- Extract Inventory-related domain behavior into InventoryService boundary.
- Replace TaskService direct reporting calls with event-driven reporting.
- Clarify ownership for shared task/device contracts in documentation.

## Longer-term options
- Split TaskService into command and projection services.
- Introduce explicit service ownership metadata in service manifests.
EOF
```

---

## Why this is unique

- Cortex measures boundary health using graph coupling and ownership signals.
- It identifies both split and merge candidates, not just code smells.
- It makes service boundary analysis evidence-based and repeatable.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
