# Cortex Dependency Inversion Rescue Playbook

This playbook demonstrates how to find low-level implementation details that are leaking upward into higher-level services.

The key insight: **Correct layering protects architecture; leaked dependencies are early erosion signals.**

---

## User Intent

> “Where is a low-level detail leaking upward into higher-level services?”

This is dependency direction analysis through graph edges and architectural rules.

---

## Focus

- UI/BFF depending on persistence models
- Domain depending on infrastructure
- Application layer depending on transport-specific DTOs
- Shared library pulling in service-specific behavior

---

## Outputs

- `inversion-violations.md`
- `dependency-paths.json`
- `recommended-seams.md`
- `refactor-sequence.md`

---

## Phase 1: Collect dependency paths

### Step 1.1: Analyze the repo

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Extract lower-to-higher edges

```bash
cat examples/task-service/.cortex/graph/edges.json | jq '[.[] | select(.kind == "depends" or .kind == "uses") | select(.source | contains("infrastructure") and .target | contains("application"))]'
```

---

## Phase 2: Identify inversion violations

### Step 2.1: Detect bad layer crossings

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const violations = edges.filter(e => e.source.includes("infrastructure") && e.target.includes("domain"));
fs.writeFileSync("examples/task-service/.cortex/inversion-violations.json", JSON.stringify(violations, null, 2));
'
```

### Step 2.2: Write the violation report

```bash
cat > examples/task-service/.cortex/inversion-violations.md <<'EOF'
# Dependency Inversion Violations

- `TaskService` domain code depends directly on `DatabaseClient`.
- `UI` layer imports `PersistenceDto` from infrastructure.

Recommendation: introduce abstraction seams and invert dependencies so higher layers depend on interfaces.
EOF
```

---

## Phase 3: Generate recommended seams

### Step 3.1: Create a seam recommendation

```bash
cat > examples/task-service/.cortex/recommended-seams.md <<'EOF'
# Recommended Seams

- Extract `TaskRepository` interface into domain layer.
- Move transport DTO mapping into application boundary.
- Introduce `IEventPublisher` in domain, implemented by infrastructure.
EOF
```

---

## Phase 4: Plan the refactor sequence

### Step 4.1: Create a safe sequence

```bash
cat > examples/task-service/.cortex/refactor-sequence.md <<'EOF'
# Refactor Sequence

1. Define domain-facing interfaces for persistence and publishing.
2. Update infrastructure to implement those interfaces.
3. Change domain code to depend on interfaces instead of concrete infrastructure classes.
4. Remove direct infrastructure imports from higher-level modules.
EOF
```

---

## Why this is unique

- Cortex finds architectural dependency inversion, not just any dependency.
- It identifies the exact bad layer crossings and the seams needed to fix them.
- It produces a safe refactor order, not merely a list of bad imports.

---

## Guardrails

- Validate interface boundaries with architects.
- Keep the refactor incremental and test-driven.
- Avoid moving behavior; only move dependency direction.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
