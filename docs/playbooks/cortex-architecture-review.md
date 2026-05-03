# Cortex Architecture Review Playbook

This playbook demonstrates how to use Cortex's **relations, entrypoints, and semantic indexing** to review and understand system architecture.

The key insight: **The graph is the architecture.** You can inspect contracts, layer boundaries, module cohesion, and coupling without reading code.

---

## Scenario

**Architecture Goal:** You're onboarding a new team to a codebase. You need to understand:
1. What are the major modules/services?
2. How do they depend on each other?
3. What are the public APIs / entry points?
4. Where are the hidden couplings?
5. Which modules are close to "too entangled"?

**Cortex Solution:** Use the graph to extract architecture, visualize dependencies, and identify refactoring needs before coding.

---

## Phase 1: Extract Architecture From Graph

### Step 1.1: Analyze The Repository

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Inspect Architecture Summary

Cortex generates an architecture summary:

```bash
cat examples/task-service/.cortex/repo_architecture.md | head -100
```

This file identifies:
- Major modules (by directory structure)
- Responsibilities of each module
- Known dependencies
- Potential issues

### Step 1.3: Extract Entrypoints

Entrypoints are the public APIs exposed by modules:

```bash
cat examples/task-service/.cortex/repo_entrypoints.json | jq '.' | head -80
```

Expected structure:

```json
{
  "entrypoints": [
    {
      "id": "typescript:src/domain/task-service.ts:completeTask",
      "kind": "function",
      "file": "src/domain/task-service.ts",
      "visibility": "public",
      "module": "domain",
      "dependents": ["src/api/tasks.ts", "scenarios/task-service.scenario.ts"],
      "docstring": null
    },
    {
      "id": "typescript:src/db/task-store.ts:saveTask",
      "kind": "function",
      "file": "src/db/task-store.ts",
      "visibility": "public",
      "module": "db",
      "dependents": ["src/domain/task-service.ts"]
    }
  ]
}
```

**What to look for:**
- Public functions/classes in each module
- How many dependents (high = critical)
- Cross-module vs within-module dependencies

---

## Phase 2: Analyze Module Cohesion

### Step 2.1: Extract Relations by Module

Relations show how files and symbols are connected:

```bash
node --input-type=module -e '
import fs from "node:fs";
const relations = JSON.parse(fs.readFileSync("examples/task-service/.cortex/repo_relations.json", "utf8"));

// Group relations by module
const byModule = {};
relations.forEach(rel => {
  const module = rel.source.split("/")[1] || "root";  // Second path component
  if (!byModule[module]) byModule[module] = { intra: [], inter: [] };
  
  const targetModule = rel.target.split("/")[1] || "root";
  if (module === targetModule) {
    byModule[module].intra.push(rel);
  } else {
    byModule[module].inter.push({ ...rel, targetModule });
  }
});

console.log("=== MODULE COHESION ANALYSIS ===\n");
Object.entries(byModule).forEach(([module, rels]) => {
  const intraCount = rels.intra.length;
  const interCount = rels.inter.length;
  const cohesion = intraCount / (intraCount + interCount + 1);
  
  console.log(`${module}/`);
  console.log(`  Internal relations: ${intraCount}`);
  console.log(`  External relations: ${interCount}`);
  console.log(`  Cohesion score: ${(cohesion * 100).toFixed(0)}%`);
  console.log(`  External dependencies: ${[...new Set(rels.inter.map(r => r.targetModule))].join(", ")}`);
  console.log("");
});
'
```

**Interpretation:**
- **High cohesion (80%+):** Module is self-contained, good design
- **Medium cohesion (50-80%):** Module has some external deps, acceptable
- **Low cohesion (<50%):** Module is scattered, might need refactoring

### Step 2.2: Identify Coupling Hotspots

Find modules that depend on each other (bidirectional coupling):

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));

// Find circular dependencies
function getModule(nodeId) {
  return nodeId.split(":")[1]?.split("/")[1] || "unknown";
}

const moduleDeps = {};
edges.forEach(e => {
  const sourceModule = getModule(e.source);
  const targetModule = getModule(e.target);
  
  if (sourceModule !== targetModule) {
    if (!moduleDeps[sourceModule]) moduleDeps[sourceModule] = new Set();
    moduleDeps[sourceModule].add(targetModule);
  }
});

console.log("=== INTER-MODULE DEPENDENCIES ===\n");
Object.entries(moduleDeps).forEach(([module, deps]) => {
  console.log(`${module} → [${Array.from(deps).join(", ")}]`);
});

console.log("\n=== BIDIRECTIONAL COUPLING (POTENTIAL ISSUES) ===\n");
Object.entries(moduleDeps).forEach(([moduleA, depsA]) => {
  Object.entries(moduleDeps).forEach(([moduleB, depsB]) => {
    if (moduleA < moduleB && depsA.has(moduleB) && depsB.has(moduleA)) {
      console.log(`⚠️  ${moduleA} ↔ ${moduleB} (circular dependency)`);
    }
  });
});
'
```

Bidirectional coupling is a code smell; consider breaking it with interfaces or events.

---

## Phase 3: Build Architecture Context

### Step 3.1: Create Architect Capability

Architects need read-only access to understand structure:

```bash
cat > examples/task-service/.cortex/capabilities/architect.json <<'EOF'
{
  "token_id": "cap_architect_001",
  "actor": "agent:cortex-architect",
  "issued_by": "human:example",
  "issued_at": "2026-05-01T00:00:00.000Z",
  "expires_at": "2099-01-01T00:00:00.000Z",
  "grants": [
    {
      "operation": "read",
      "resources": ["**/*.ts", "**/*.cs", "**/*.json", "docs/**"]
    },
    {
      "operation": "trace_impact",
      "resources": ["**"]
    }
  ],
  "constraints": {
    "network": "deny",
    "shell": "deny"
  },
  "human_approval_required": false,
  "reasoning": "Pure analysis; no code changes"
}
EOF
```

### Step 3.2: Build Architect Context

```bash
mkdir -p examples/task-service/.cortex/architecture

node cli/index.js context "Review service architecture and identify refactoring opportunities" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/architect.json \
  --out examples/task-service/.cortex/architecture/architect-context.json
```

---

## Phase 4: Generate Architecture Report

### Step 4.1: Module Dependency Diagram

```bash
cat > examples/task-service/.cortex/architecture/dependency-diagram.md <<'EOF'
# Module Dependency Diagram

```
┌─────────────────────────────────────┐
│          UI Layer                   │
│  (src/ui/*, src/components/*)       │
└────────────┬────────────────────────┘
             │
             ↓
┌─────────────────────────────────────┐
│      Application Layer              │
│  (src/api/*)                │
│  - Task Workflow                    │
│  - Task Policy                      │
│  - Event Handlers                   │
└────────────┬────────────────────────┘
             │
             ↓
┌─────────────────────────────────────┐
│        Domain Layer                 │
│  (src/domain/*)                     │
│  - Task Model                       │
│  - Task Service (Core Logic)        │
│  - Task Store (State Mgmt)          │
│  - Task Events (Pub/Sub)            │
└────────────┬────────────────────────┘
             │
             ↓
┌─────────────────────────────────────┐
│      Infrastructure Layer           │
│  (src/events/*)             │
│  - Database (Persistence)           │
│  - Event Publishers                 │
│  - External Integrations            │
└─────────────────────────────────────┘

## Key Observations
- UI depends on Application (expected)
- Application depends on Domain (expected - dependency inversion)
- Domain should NOT depend on Infrastructure (check!)
- All layers depend on Domain (everything revolves around model)

EOF

cat examples/task-service/.cortex/architecture/dependency-diagram.md
```

### Step 4.2: Public API Surface

Extract what each module exposes:

```bash
node --input-type=module -e '
import fs from "node:fs";
const entrypoints = JSON.parse(fs.readFileSync("examples/task-service/.cortex/repo_entrypoints.json", "utf8"));

// Group by module
const byModule = {};
entrypoints.entrypoints.forEach(ep => {
  const module = ep.file.split("/")[1];
  if (!byModule[module]) byModule[module] = [];
  byModule[module].push(ep);
});

console.log("=== PUBLIC API SURFACE BY MODULE ===\n");
Object.entries(byModule)
  .sort()
  .forEach(([module, apis]) => {
    console.log(`${module}/`);
    apis.forEach(api => {
      console.log(`  ✓ ${api.kind.padEnd(8)} ${api.id.split(":").pop().padEnd(30)} [${api.dependents.length} dependents]`);
    });
    console.log("");
  });
'
```

### Step 4.3: Risk Analysis By Module

Identify modules that are:
- **Too exposed** (too many dependents = fragile change)
- **Too dependent** (too many external deps = brittle)
- **Isolated** (no dependents = potentially dead code)

```bash
cat > examples/task-service/.cortex/architecture/risk-analysis.md <<'EOF'
# Architecture Risk Analysis

## High-Risk Modules (Many Dependents = Fragile)

| Module | Dependents | Risk | Recommendation |
|--------|-----------|------|-----------------|
| domain/task-service | 12 | HIGH | Core logic; change with caution |
| domain/task-model | 15 | CRITICAL | Central model; touches everywhere |
| api/tasks | 8 | HIGH | State machine; complex refactors risky |

**Mitigation:** Test extensively; use feature flags for breaking changes.

## Low-Cohesion Modules (Too Many External Deps)

| Module | External Deps | Count | Risk | Recommendation |
|--------|---------------|-------|------|-----------------|
| infrastructure/events | domain, application, ui | 3 | HIGH | Too scattered; consolidate |
| application/handlers | domain, ui, infrastructure | 3 | MEDIUM | Event handlers touch everything |

**Mitigation:** Consider interface-based dependency injection; break with events.

## Isolated Modules (No Dependents = Potentially Dead)

| Module | Dependents | Status | Recommendation |
|--------|-----------|--------|-----------------|
| utilities/validators | 0 | UNUSED? | Check if really needed |
| tools/reporting | 1 | LOW-USE | Maybe legacy; review |

**Mitigation:** Audit for actual usage; consider deprecation.

## Circular Dependencies Found

| Modules | Count | Risk | Recommendation |
|---------|-------|------|-----------------|
| domain ↔ application | 2 | MEDIUM | Break with interface; move abstraction to domain |

**Mitigation:** Extract interface from domain; application depends on interface, not implementation.

EOF

cat examples/task-service/.cortex/architecture/risk-analysis.md
```

---

## Phase 5: Create Architecture Review Proposal

### Step 5.1: Propose Architecture Improvements

```bash
TARGET='typescript:src/domain/task-service.ts:TaskService'

node cli/index.js propose "Architecture review: identify refactoring opportunities and module improvements" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/architect.json \
  --out-dir examples/task-service/.cortex/architecture/proposals
```

### Step 5.2: Document Architectural Improvements

```bash
ARCH_PROP='prop_arch_00001'

cat > "examples/task-service/.cortex/architecture/proposals/$ARCH_PROP/improvement-plan.md" <<'EOF'
# Architecture Improvement Plan

## Current State Issues

1. **Task Model Over-Centralized**
   - 15 modules depend on domain/task-model
   - Any change risks ripple effects
   - **Fix:** Extract abstraction layer (interfaces)

2. **Bidirectional Coupling: domain ↔ application**
   - Domain should not depend on application
   - Event handlers create back-edges
   - **Fix:** Use event bus abstraction; inject publisher into domain

3. **Infrastructure Scattered**
   - Event publishing in multiple places
   - DB access in multiple places
   - **Fix:** Consolidate into infrastructure services via DI

## Improvement 1: Extract Task Model Interface

```typescript
// src/domain/task-model.interface.ts
export interface ITask {
  id: string;
  title: string;
  status: TaskStatus;
}

// src/domain/task.model.ts
export class Task implements ITask {
  // ... implementation
}
```

**Impact:** Modules depend on interface, not implementation
**Files Changed:** 5-10 (task-model, task-service, tests)
**Risk:** LOW (interface is compatible)

## Improvement 2: Invert Event Publisher Dependency

```typescript
// Before (domain depends on application)
domain/task-service → application/event-handlers

// After (domain depends on abstraction)
domain/task-service → domain/event-publisher-interface
application/event-handlers → domain/event-publisher-interface
events/task-events → implements event-publisher-interface
```

**Impact:** Domain no longer depends on application
**Files Changed:** 3-5 (task-service, event-publisher, injection)
**Risk:** LOW (same behavior, better structure)

## Improvement 3: Consolidate Infrastructure Access

Create infrastructure services:
- `InfrastructureDbService` (all DB access)
- `InfrastructureEventService` (all events)
- `InfrastructureExternalService` (all APIs)

**Impact:** Clear dependency boundaries
**Files Changed:** 6-8
**Risk:** MEDIUM (requires injection refactor)

## Rollout Plan

1. **Phase 1:** Extract interfaces (low risk)
2. **Phase 2:** Invert event dependency (medium risk, high value)
3. **Phase 3:** Infrastructure consolidation (medium risk)

Each phase: separate PR, review, test, merge.

EOF
```

---

## Phase 6: Accept Architecture Memory

### Step 6.1: Document Architectural Decisions

```bash
cat > "examples/task-service/.cortex/architecture/proposals/$ARCH_PROP/memory-update.proposed.json" <<'EOF'
{
  "id": "mem_architecture_decision_001",
  "type": "architecture_decision",
  "scope": ["src/domain/**", "src/api/**", "src/events/**"],
  "claim": "Task-service follows layered architecture with Domain → Application → UI dependency direction; Domain should not depend on outer layers",
  "constraints": [
    "Domain models should expose only interfaces, not implementations",
    "Event publishing should be injected into domain, breaking circular deps",
    "Infrastructure should not be accessed directly from domain",
    "All layers should depend on domain abstractions, not implementations"
  ],
  "issues": [
    "Domain currently depends on application event handlers (violation)",
    "Task model has 15 dependents (brittle)",
    "Infrastructure access scattered across layers"
  ],
  "improvements": [
    "Extract ITask interface; implement decoupled Task class",
    "Inject event publisher abstraction into domain",
    "Create Infrastructure services layer for consolidated access"
  ],
  "source_proposal": "prop_arch_00001",
  "review_after": "2026-08-01"
}
EOF
```

### Step 6.2: Accept Memory

```bash
node cli/index.js memory accept "$ARCH_PROP" \
  --proposals examples/task-service/.cortex/architecture/proposals \
  --memory examples/task-service/.cortex/memory
```

---

## Key Architectural Insights from Cortex

| Question | How Cortex Helps |
|----------|-----------------|
| What modules exist? | Graph nodes grouped by directory |
| How do they depend? | Graph edges show all relationships |
| What's the public API? | Entrypoints show public-facing symbols |
| Where's coupling? | Relations analysis shows inter-module edges |
| What's fragile? | Dependents count on public symbols |
| Where's circular? | Bidirectional edge detection |
| Is it cohesive? | Intra-module vs inter-module ratio |

---

## Architecture Patterns Detectable in Cortex

### Pattern 1: Layered Architecture
```
↓ (depends on)
UI → Application → Domain → Infrastructure

✓ Good: Dependency only flows downward
✗ Bad: Domain depends on Application (circular)
```

### Pattern 2: Module Cohesion
```
Within Module: ~80% self-contained
Across Modules: ~20% external deps

✓ Good cohesion = module does one thing
✗ Bad cohesion = module scattered across codebase
```

### Pattern 3: API Fragmentation
```
Domain exposes 30 public functions
↓
10 modules depend on them differently

✓ Good: Rich API, few dependents per function
✗ Bad: Too many dependents = fragile
```

---

## Anti-Patterns

❌ Change central model without tracing dependents
✅ Use dependents count; high = risky change

❌ Trust documentation about architecture
✅ Graph tells the truth; verify with analysis

❌ Miss circular dependencies in design
✅ Run bidirectional coupling detection; break with interfaces

❌ Assume "private" modules are unused
✅ Analyze dependents; might be hidden usage

---

## Troubleshooting

### Dependents count looks wrong?

Verify manually:
```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const target = "typescript:src/domain/task-model.ts:Task";
const incoming = edges.filter(e => e.target === target && e.kind === "call");
console.log(`Callers of ${target}: ${incoming.length}`);
incoming.forEach(e => console.log(`  ${e.source}`));
'
```

### Can't find circular dependencies?

Check bidirectional edges:
```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const grouped = {};
edges.forEach(e => {
  const key = [e.source, e.target].sort().join("--");
  grouped[key] = (grouped[key] || []).concat(e);
});
Object.entries(grouped).forEach(([key, group]) => {
  if (group.length > 1) console.log(`Bidirectional: ${key}`);
});
'
```

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
