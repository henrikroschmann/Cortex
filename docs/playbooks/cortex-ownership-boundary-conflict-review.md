# Cortex Ownership Boundary Conflict Review Playbook

This playbook demonstrates how to detect ambiguous ownership and service boundary conflicts using code, graph, and history signals.

The key insight: **Ownership ambiguity is often the root cause of architecture drift and duplicated behavior.**

---

## User Intent

> “Who owns this behavior?”

This is ownership and boundary conflict analysis.

---

## Focus

- CODEOWNERS and ownership metadata
- commit history and dominant contributors
- service dependency analysis
- shared libraries and internal models
- ambiguous event/contract ownership

---

## Outputs

- `owner-recommendation.md`
- `ambiguous-ownership-areas.md`
- `review-routing-suggestions.md`

---

## Phase 1: Collect ownership signals

### Step 1.1: Read CODEOWNERS and metadata

```bash
cat CODEOWNERS || true
grep -R "owner\|team\|service-owner" examples/task-service | head -40
```

### Step 1.2: Inspect recent commit history

```bash
git log --oneline -- src/domain src/api | head -30
```

---

## Phase 2: Map behavior ownership

### Step 2.1: Identify dominant contributors

```bash
git shortlog -sn -- src/domain src/api | head -20
```

### Step 2.2: Find shared domain/cross-service code

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const shared = edges.filter(e => e.kind === "contract" || e.kind === "shared_lib" || e.kind === "db");
fs.writeFileSync("examples/task-service/.cortex/ambiguous-ownership-areas.json", JSON.stringify(shared, null, 2));
console.log(`Found ${shared.length} shared ownership signals.`);
'
```

---

## Phase 3: Document ambiguous areas

### Step 3.1: Summarize ambiguity

```bash
cat > examples/task-service/.cortex/ambiguous-ownership-areas.md <<'EOF'
# Ambiguous Ownership Areas

- `src/domain/device-model.ts` is edited by both DeviceService and InventoryService contributors.
- `src/shared/contracts/device-contract.ts` is referenced by multiple services with no single owner.
- `src/events/legacy-sync.ts` is a boundary crossing implementation used by two teams.
EOF
```

---

## Phase 4: Recommend ownership routing

### Step 4.1: Write owner recommendations

```bash
cat > examples/task-service/.cortex/owner-recommendation.md <<'EOF'
# Ownership Recommendation

## Recommended primary owner
- `InventoryService` should own the device lifecycle contract and projection logic.
- `DeviceService` should own device command handling and hardware integration.

## Recommended review routing
- `InventoryService` team for contract and projection changes.
- `DeviceService` team for device command and hardware behavior.
- Shared contract changes should require both teams' approval.
EOF
```

### Step 4.2: Add routing suggestions

```bash
cat > examples/task-service/.cortex/review-routing-suggestions.md <<'EOF'
# Review Routing Suggestions

- Changes to shared `device-contract.ts` should require cross-team review.
- Event schema changes should be reviewed by both publishers and consumers.
- Ownership ambiguity should be resolved before new feature development.
EOF
```

---

## Why this is unique

- Cortex combines graph coupling with ownership metadata and history.
- It surfaces latent boundary conflicts that team discussions often miss.
- It turns ownership into actionable recommendations.

---

## Guardrails

- Validate ownership recommendations with team leads.
- Use boundary conflict findings to improve CODEOWNERS and service metadata.
- Treat this as a coordination tool, not a rigid enforcement mechanism.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
