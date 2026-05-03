# Cortex Runtime Ownership Map Playbook

This playbook demonstrates how to map who owns runtime behavior using graph, ownership metadata, and commit history.

The key insight: **Ownership is not just code location—it is runtime responsibility and change accountability.**

---

## User Intent

> “Who owns this behavior?”

This is runtime ownership mapping for services and operational behavior.

---

## Focus

- CODEOWNERS
- commit history
- service ownership metadata
- dominant contributors
- deployment ownership

---

## Outputs

- `owner-recommendation.md`
- `ambiguous-ownership-areas.md`
- `review-routing-suggestions.md`

---

## Phase 1: Gather ownership sources

### Step 1.1: Read CODEOWNERS and service metadata

```bash
cat CODEOWNERS || true
cat examples/task-service/.cortex/manifest.json | jq '.serviceMetadata'
```

### Step 1.2: Inspect commit contributors

```bash
git shortlog -sn -- examples/task-service/src | head -20
```

---

## Phase 2: Map runtime behavior to owners

### Step 2.1: Identify behavior entrypoints

```bash
cat examples/task-service/.cortex/repo_entrypoints.json | jq '.entrypoints | map({id,file,kind})'
```

### Step 2.2: Connect entrypoints to owners

```bash
node --input-type=module -e '
import fs from "node:fs";
const entries = JSON.parse(fs.readFileSync("examples/task-service/.cortex/repo_entrypoints.json", "utf8"));
const owners = [{path: "src/domain", owner: "domain-team"}, {path: "src/events", owner: "infra-team"}];
const map = entries.entrypoints.map(ep => ({ id: ep.id, file: ep.file, owner: owners.find(o => ep.file.startsWith(o.path))?.owner || "unknown" }));
fs.writeFileSync("examples/task-service/.cortex/runtime-ownership-map.json", JSON.stringify(map, null, 2));
'
```

---

## Phase 3: Document ownership ambiguity

### Step 3.1: Summarize ambiguous areas

```bash
cat > examples/task-service/.cortex/ambiguous-ownership-areas.md <<'EOF'
# Ambiguous Ownership Areas

- `src/shared/contracts` has no clear runtime owner.
- `src/events/observability` is modified by multiple teams.
- `src/domain/device-model.ts` is owned by both DeviceService and InventoryService contributors.
EOF
```

---

## Phase 4: Recommend ownership and review routes

### Step 4.1: Write recommendations

```bash
cat > examples/task-service/.cortex/owner-recommendation.md <<'EOF'
# Ownership Recommendation

- Assign `TaskService` runtime behavior ownership to the Task team.
- Assign `InventoryService` projection ownership to the Inventory team.
- Shared contract changes require both owners' review.
EOF
```

### Step 4.2: Add review routing suggestions

```bash
cat > examples/task-service/.cortex/review-routing-suggestions.md <<'EOF'
# Review Routing Suggestions

- Shared contract changes: cross-team review.
- Event schema changes: review by both publisher and all consumers.
- Observability changes: review by SRE and owning service.
EOF
```

---

## Why this is unique

- Cortex bridges code ownership with runtime responsibility.
- It highlights ownership ambiguity where operational behavior crosses teams.
- It produces practical routing guidance, not just a blame map.

---

## Guardrails

- Validate recommended owners with team leads.
- Use ownership findings to improve CODEOWNERS and service manifests.
- Keep ownership guidance lightweight and review-focused.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
