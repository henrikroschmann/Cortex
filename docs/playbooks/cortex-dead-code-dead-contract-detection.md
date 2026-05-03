# Cortex Dead Code and Dead Contract Detection Playbook

This playbook demonstrates how to identify safely removable code, contracts, and event fields using graph analysis, references, and test signals.

The key insight: **Deletion is riskier than addition, so it should be evidence-driven.**

---

## User Intent

> “What can we safely remove?”

This is safe deletion analysis for code, contracts, and events.

---

## Focus

- symbol references
- event consumers
- HTTP callers
- config references
- tests
- docs references
- feature flags
- deployment references

---

## Outputs

- `removal-candidates.md`
- `confidence-levels.json`
- `required-verification.md`
- `safe-delete-proposal.patch`

---

## Phase 1: Find unreferenced symbols

### Step 1.1: Analyze the repo

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Search for dead symbols

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const defined = new Set(nodes.map(n => n.id));
const referenced = new Set(edges.flatMap(e => [e.source, e.target]));
const dead = nodes.filter(n => !referenced.has(n.id));
fs.writeFileSync("examples/task-service/.cortex/dead-symbol-candidates.json", JSON.stringify(dead, null, 2));
console.log(`Found ${dead.length} dead symbol candidates.`);
'
```

---

## Phase 2: Validate contract usage

### Step 2.1: Locate contract definitions

```bash
grep -R "interface \|type \|class \|schema" examples/task-service/src --include="*.ts" | head -40
```

### Step 2.2: Find unused contract fields

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const fieldUsage = edges.filter(e => e.kind === "field_access");
const fields = fieldUsage.reduce((acc, e) => {
  const field = e.target.split(":").pop();
  acc[field] = (acc[field] || 0) + 1;
  return acc;
}, {});
fs.writeFileSync("examples/task-service/.cortex/dead-contract-fields.json", JSON.stringify(fields, null, 2));
'
```

---

## Phase 3: Score removal confidence

### Step 3.1: Create confidence levels

```bash
cat > examples/task-service/.cortex/confidence-levels.json <<'EOF'
{
  "high": ["unused functions", "dead event fields with no consumer usage"],
  "medium": ["symbols referenced only in tests", "legacy config keys"],
  "low": ["symbols referenced indirectly by generated code", "fields with unknown runtime consumers"]
}
EOF
```

### Step 3.2: Draft removal candidate report

```bash
cat > examples/task-service/.cortex/removal-candidates.md <<'EOF'
# Removal Candidates

## High confidence
- `legacyComputerId` field in `TaskCompletedPayload`
- `src/events/legacy-sync.ts`

## Medium confidence
- `src/domain/old-task-retrieval.ts` (referenced only by legacy tests)
- `src/config/feature-toggles.ts` entries not used in runtime graph

## Low confidence
- `src/shared/legacy-contract.ts` (could be used by external consumers)
EOF
```

---

## Phase 4: Plan safe verification

### Step 4.1: Define verification requirements

```bash
cat > examples/task-service/.cortex/required-verification.md <<'EOF'
# Required Verification

- Run unit and integration tests for target symbols
- Validate event contract consumers after field removal
- Confirm no runtime config references remain
- Review docs and deployment manifests for removed artifacts
EOF
```

---

## Phase 5: Propose safe delete patch

### Step 5.1: Create patch proposal

```bash
cat > examples/task-service/.cortex/safe-delete-proposal.patch <<'EOF'
--- a/src/events/task-events.ts
+++ b/src/events/task-events.ts
@@
-  legacyComputerId?: string;
+  // legacyComputerId removed after consumer validation
EOF
```

---

## Why this is unique

- Most tools can only highlight unused code, not safe removal candidates.
- Cortex combines graph usage, contract analysis, tests, and docs evidence.
- It produces a confidence-ranked deletion plan rather than an unsafe cleanup.

---

## Guardrails

- Always verify with tests and runtime evidence.
- Keep low-confidence removals behind feature flags or in a cleanup PR.
- Consult consumers before removing shared contracts.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
