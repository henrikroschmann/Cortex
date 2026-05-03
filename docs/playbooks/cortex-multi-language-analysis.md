# Cortex Multi-Language Analysis Playbook

This playbook demonstrates how Cortex handles **polyglot codebases** where C#, TypeScript, and other languages coexist.

The key insight: **Cortex unifies multi-language codebases into a single semantic graph.** You can trace impact across language boundaries.

---

## Scenario

**Real-world Problem:** You have a C# backend service and TypeScript frontend. The backend exposes a REST API; the frontend calls it. You want to:
1. Understand which C# endpoints are used by the frontend
2. Trace what happens when you rename a backend model
3. Find unused backend endpoints
4. Ensure type compatibility between frontend requests and backend responses

**Cortex Solution:** Single graph with both C# and TypeScript nodes and edges crossing language boundaries.

---

## Phase 1: Analyze Multi-Language Repository

### Step 1.1: Run Analysis (Cortex Detects Both Languages)

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

Cortex runs:
- **TypeScript AST extraction** on `.ts/.tsx` files
- **C# AST extraction** on `.cs` files (if present)
- **Merged signature database** combining both
- **Unified graph** with cross-language edges

### Step 1.2: Inspect Language Coverage

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));

const byLanguage = {};
nodes.forEach(n => {
  const lang = n.language || "unknown";
  byLanguage[lang] = (byLanguage[lang] || 0) + 1;
});

console.log("=== GRAPH COVERAGE BY LANGUAGE ===");
Object.entries(byLanguage).forEach(([lang, count]) => {
  console.log(`${lang}: ${count} nodes`);
});

console.log("\n=== NODES BY TYPE ===");
const byType = {};
nodes.forEach(n => {
  byType[n.type] = (byType[n.type] || 0) + 1;
});
Object.entries(byType).forEach(([type, count]) => {
  console.log(`${type}: ${count}`);
});
'
```

Expected output:

```txt
=== GRAPH COVERAGE BY LANGUAGE ===
typescript: 45 nodes
csharp: 32 nodes
file: 30 nodes

=== NODES BY TYPE ===
file: 30
symbol: 76
class: 15
interface: 8
function: 20
method: 14
```

### Step 1.3: Find Cross-Language Edges

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));

// Find edges between different languages
const crossLang = edges.filter(e => {
  const source = nodes.find(n => n.id === e.source);
  const target = nodes.find(n => n.id === e.target);
  return source && target && source.language !== target.language;
});

console.log(`=== CROSS-LANGUAGE RELATIONSHIPS ===`);
console.log(`Found: ${crossLang.length} edges crossing language boundaries\n`);

const byKind = {};
crossLang.forEach(e => {
  byKind[e.kind] = (byKind[e.kind] || 0) + 1;
});

console.log("By edge type:");
Object.entries(byKind).forEach(([kind, count]) => {
  console.log(`  ${kind}: ${count}`);
});

console.log("\n=== EXAMPLES ===");
crossLang.slice(0, 5).forEach(e => {
  const source = nodes.find(n => n.id === e.source);
  const target = nodes.find(n => n.id === e.target);
  console.log(`${source.language}:${e.source.split(":").pop()}`);
  console.log(`  --[${e.kind}]-->`);
  console.log(`${target.language}:${e.target.split(":").pop()}\n`);
});
'
```

Expected cross-language patterns:
- TypeScript REST calls → C# API endpoints
- TypeScript models → C# DTOs
- TypeScript error handlers → C# exception types

---

## Phase 2: Trace Impact Across Language Boundaries

### Step 2.1: Backend Model Change Impact

**Scenario:** You want to rename a C# model `TaskUpdateRequest` to `TaskUpdateCommand`.

Trace the impact:

```bash
TARGET='csharp:src/Domain/Commands/TaskUpdateRequest.cs:TaskUpdateRequest'

node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction both \
  --max-depth 4 > examples/task-service/.cortex/multi-lang/impact-backend-rename.json

cat examples/task-service/.cortex/multi-lang/impact-backend-rename.json | jq '.'
```

**What to look for:**

```json
{
  "target": "csharp:src/Domain/Commands/TaskUpdateRequest.cs:TaskUpdateRequest",
  "directImpact": [
    "csharp:src/Controllers/TaskController.cs:UpdateTask",
    "csharp:src/Services/TaskService.cs:ProcessUpdate"
  ],
  "indirectImpact": [
    "typescript:src/api/task-api.ts:saveTask",
    "typescript:src/hooks/useTaskForm.ts:onSubmit"
  ],
  "crossLanguageImpact": {
    "typescript_callers": [
      "typescript:src/api/task-api.ts:saveTask"
    ],
    "csharp_affectedFiles": [
      "src/Controllers/TaskController.cs",
      "src/Services/TaskService.cs",
      "tests/TaskServiceTests.cs"
    ]
  },
  "riskLevel": "high",
  "warnings": [
    "C# type exported via REST API",
    "TypeScript client depends on exact model name",
    "5+ TypeScript callsites must be updated"
  ]
}
```

**Interpretation:**
- Changing C# model breaks TypeScript client code
- 5+ TypeScript call sites must be updated
- Tests in both languages need changes
- Risk is HIGH because of cross-language dependency count

### Step 2.2: Frontend API Change Impact

**Scenario:** TypeScript frontend adds a new field to task submission.

```bash
TARGET='typescript:src/api/task-api.ts:submitTask'

node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction forward \
  --max-depth 3 > examples/task-service/.cortex/multi-lang/impact-frontend-api.json

cat examples/task-service/.cortex/multi-lang/impact-frontend-api.json | jq '.indirectImpact, .crossLanguageImpact'
```

**Expected:**
- TypeScript locally: forms, hooks, tests
- C# downstream: controller receives new field, service validates it, database schema might need migration

### Step 2.3: Shared Type Analysis

Find interfaces/models that are semantically similar across languages:

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));

// Find type definitions that might be related
const csTypes = nodes.filter(n => n.language === "csharp" && (n.kind === "class" || n.kind === "interface"));
const tsTypes = nodes.filter(n => n.language === "typescript" && (n.kind === "interface" || n.kind === "type"));

console.log("=== C# TYPES (Data Models) ===");
csTypes.slice(0, 10).forEach(n => {
  console.log(`${n.id} (${n.kind})`);
});

console.log("\n=== TypeScript TYPES (API Models) ===");
tsTypes.slice(0, 10).forEach(n => {
  console.log(`${n.id} (${n.kind})`);
});

console.log("\n💡 These might be paired (C# model ↔ TS type)");
console.log("Check for naming similarity: Task, TaskDTO, ITask, Task, etc.");
'
```

---

## Phase 3: Build Multi-Language Context

### Step 3.1: Create Full-Stack Developer Capability

Full-stack developers need access to both languages:

```bash
cat > examples/task-service/.cortex/capabilities/fullstack-developer.json <<'EOF'
{
  "token_id": "cap_fullstack_dev_001",
  "actor": "agent:cortex-fullstack",
  "issued_by": "human:example",
  "issued_at": "2026-05-01T00:00:00.000Z",
  "expires_at": "2099-01-01T00:00:00.000Z",
  "grants": [
    {
      "operation": "read",
      "resources": [
        "src/**",
        "tests/**",
        "**/*.json",
        "memory:*"
      ]
    },
    {
      "operation": "trace_impact",
      "resources": ["**"]
    },
    {
      "operation": "propose_patch",
      "resources": [
        "src/**",
        "tests/**"
      ]
    }
  ],
  "constraints": {
    "max_files_changed": 20,
    "max_diff_lines": 500,
    "verification_required": ["npm test", "dotnet test"],
    "network": "deny",
    "shell": "deny",
    "denied_paths": ["**/.env", "**/secrets/**"]
  },
  "human_approval_required": true
}
EOF
```

### Step 3.2: Build Full-Stack Context

```bash
mkdir -p examples/task-service/.cortex/multi-lang

node cli/index.js context "Rename TaskUpdateRequest model across C# and TypeScript" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/fullstack-developer.json \
  --memory examples/task-service/.cortex/memory \
  --out examples/task-service/.cortex/multi-lang/fullstack-context.json
```

### Step 3.3: Inspect Multi-Language Context

```bash
cat examples/task-service/.cortex/multi-lang/fullstack-context.json | jq '.'
```

Look for:
- `included.files` – both C# and TypeScript files
- `included.symbols` – both language symbols
- `included.graph_edges` – edges crossing language boundaries
- `crossLanguageDependencies` – file/symbol pairs in different languages

---

## Phase 4: Create Cross-Language Proposal

### Step 4.1: Propose Multi-Language Change

```bash
TARGET='csharp:src/Domain/Commands/TaskUpdateRequest.cs:TaskUpdateRequest'

node cli/index.js propose "Rename TaskUpdateRequest to TaskUpdateCommand across C# and TypeScript" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/fullstack-developer.json \
  --out-dir examples/task-service/.cortex/multi-lang/proposals
```

Capture proposal:

```bash
LANG_PROP='prop_multi_lang_00001'  # Update with actual
```

### Step 4.2: Inspect Proposal Evidence

The proposal evidence should show:

```bash
cat "examples/task-service/.cortex/multi-lang/proposals/$LANG_PROP/evidence.json" | jq '.'

# Look for:
# - affectedSymbols: both csharp and typescript
# - affectedFiles: both .cs and .ts files
# - crossLanguageDependencies: explicit list
# - verification: npm test AND dotnet test
```

### Step 4.3: Document Cross-Language Change Strategy

```bash
cat > "examples/task-service/.cortex/multi-lang/proposals/$LANG_PROP/change-strategy.md" <<'EOF'
# Cross-Language Change Strategy

## Change: TaskUpdateRequest → TaskUpdateCommand

### C# Changes
1. Rename class in src/Domain/Commands/TaskUpdateRequest.cs
2. Update TaskController.UpdateTask(TaskUpdateCommand)
3. Update TaskService.ProcessUpdate(TaskUpdateCommand)
4. Rename in tests: TaskServiceTests.cs, TaskControllerTests.cs

### TypeScript Changes
1. Rename interface in src/api/types/TaskUpdate.ts
2. Update task-api.ts submitTask() model reference
3. Update all form hooks (useTaskForm, useTaskSubmit)
4. Rename in tests: task-api.test.ts, useTaskForm.test.ts

### Verification (Both Languages)
```bash
cd backend && dotnet test  # C# tests must pass
cd frontend && npm test    # TypeScript tests must pass
```

### Deployment Order
1. Deploy backend with new model name FIRST (accepts both names)
2. Deploy frontend with new model name (uses new name)
3. Deprecate old model name in backend (next release)

### Backward Compatibility
Backend initially accepts both TaskUpdateRequest and TaskUpdateCommand to allow gradual rollout.

EOF
```

---

## Phase 5: Multi-Language Verification

### Step 5.1: Both Test Suites Must Pass

```bash
# C# tests
echo "=== C# TESTS ==="
cd examples/task-service
dotnet test 2>&1 | grep -E "Test Run|Passed|Failed"

echo ""
echo "=== TypeScript TESTS ==="
npm test 2>&1 | grep -E "Tests:|PASS|FAIL"
```

**Gate:** Both must pass 100% before approval.

### Step 5.2: Type Safety Check Across Boundaries

Create a validation script:

```bash
cat > examples/task-service/.cortex/multi-lang/validate-types.sh <<'EOF'
#!/bin/bash

echo "=== CROSS-LANGUAGE TYPE COMPATIBILITY CHECK ==="

# Extract C# model definition
echo "C# TaskUpdateCommand:"
grep -A 10 "class TaskUpdateCommand" examples/task-service/src/Domain/Commands/*.cs | head -15

echo ""
echo "TypeScript TaskUpdateCommand:"
grep -A 10 "interface TaskUpdateCommand" examples/task-service/src/api/types/*.ts | head -15

echo ""
echo "Manual Check:"
echo "✓ Property names match (camelCase vs PascalCase respects convention)"
echo "✓ Types align (int → number, string → string, etc)"
echo "✓ Required fields match on both sides"
echo "✓ Optional fields match (null/undefined handling)"
EOF

chmod +x examples/task-service/.cortex/multi-lang/validate-types.sh
bash examples/task-service/.cortex/multi-lang/validate-types.sh
```

---

## Phase 6: Accept Multi-Language Memory

### Step 6.1: Document Cross-Language Pattern

```bash
cat > examples/task-service/.cortex/multi-lang/proposals/$LANG_PROP/memory-update.proposed.json <<'EOF'
{
  "id": "mem_multilang_pattern_001",
  "type": "cross_language_pattern",
  "scope": ["src/Domain/**", "src/**"],
  "claim": "C# domain models that are exposed via REST API must have corresponding TypeScript types; changes to model names must be coordinated across both languages",
  "constraints": [
    "Rename C# model first",
    "Deploy backend with backward compatibility (accept both old/new names)",
    "Update TypeScript types",
    "Deploy frontend",
    "Verify cross-language tests pass",
    "Both dotnet test and npm test must be green"
  ],
  "affected_files_pattern": {
    "csharp": ["src/Domain/**", "src/Controllers/**", "src/Services/**"],
    "typescript": ["src/api/**", "src/hooks/**", "src/types/**"]
  },
  "verification_strategy": ["dotnet test", "npm test"],
  "deployment_order": "backend first, then frontend",
  "source_proposal": "prop_multi_lang_00001"
}
EOF
```

### Step 6.2: Accept Memory

```bash
node cli/index.js memory accept "$LANG_PROP" \
  --proposals examples/task-service/.cortex/multi-lang/proposals \
  --memory examples/task-service/.cortex/memory
```

---

## Key Multi-Language Insights

| Capability | How Cortex Helps |
|-----------|------------------|
| **Find cross-language impact** | Graph walks across .cs ↔ .ts edges |
| **Scope multi-language changes** | Evidence includes both languages |
| **Verify both languages** | verification_required: ["npm test", "dotnet test"] |
| **Document patterns** | Memory captures cross-language coordination rules |
| **Coordinate deployment** | Proposals include deployment order |
| **Type compatibility** | Manual validation but evidence guides it |

---

## Multi-Language Patterns in Practice

### Pattern 1: Backend Model Change
```
C# Model Change
  ↓
Trace Impact shows TypeScript API clients
  ↓
Update C# + TypeScript + Tests together
  ↓
Verify: dotnet test + npm test both green
  ↓
Deploy: Backend first (backward compat), then Frontend
  ↓
Memory: Document the coordinate change pattern
```

### Pattern 2: Frontend Feature Needs Backend Support
```
New TypeScript Form Field
  ↓
Trace shows C# controller/service need updates
  ↓
Propose: Add DTO field + validation + tests
  ↓
Verify: Both language test suites
  ↓
Deploy: Backend first, frontend second
  ↓
Memory: Feature required both-language changes
```

---

## Anti-Patterns

❌ Change C# model, assume TypeScript client is fine
✅ Trace impact; it will show TypeScript dependencies

❌ Update TypeScript types but forget C# DTOs
✅ Proposal evidence includes both languages

❌ Deploy frontend before backend changes are live
✅ Memory documents deployment order for future

❌ Skip tests because "same change logic"
✅ Run dotnet test + npm test; both must pass

---

## Troubleshooting

### Trace impact shows no TypeScript nodes even though frontend calls backend?

Check:
```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const crossLang = edges.filter(e => e.kind.includes("call") || e.kind.includes("http"));
console.log("Cross-language edges:", crossLang.length);
'
```

Frontend-backend calls may be HTTP (not direct code calls) and might not be in graph. Document them manually in proposal.

### Types don't match between C# and TypeScript

Use validation script to manually check:
```bash
bash examples/task-service/.cortex/multi-lang/validate-types.sh
```

Graph can't enforce type compatibility; evidence guides manual review.

### Verification fails on one language but passes on other

Fix the failing tests before approval. Graph shows both need to pass; this prevents undetected bugs.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
