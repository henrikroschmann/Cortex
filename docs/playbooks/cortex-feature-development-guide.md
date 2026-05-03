# Cortex Feature Development Playbook

This playbook shows how to use Cortex for a complete feature request workflow: from request to implementation to verification to learned memory.

Unlike the governance playbook, this guide emphasizes **graph walking**, **role-based contexts**, and **iterative refinement**.

Run all commands from the repository root.

## Scenario

**Feature Request:** "Task completion should emit a standardized 'TaskCompleted' event so external systems can react without tight coupling."

**Context:** The task-service currently notifies subscribers via direct method calls in `completeTask()`. We need to:
1. Create an event abstraction
2. Refactor `completeTask()` to emit the event
3. Keep existing subscribers working
4. Add tests for event emission
5. Document the pattern for future task events

**Decision Gate:** This modifies core task service behavior, so it requires approval.

---

## Phase 1: Repository Analysis & Graph Discovery

### Step 1.1: Analyze The Repository

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

Expected outputs: a complete graph in `examples/task-service/.cortex/graph/`

### Step 1.2: Understand The Graph Structure

The graph is your **semantic map** of the repo. Every node is a code element; every edge is a relationship.

List all symbol nodes to understand what you're working with:

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const symbols = nodes.filter(n => n.type === "symbol").sort((a, b) => a.id.localeCompare(b.id));
console.log("=== SYMBOL NODES ===");
symbols.forEach(s => console.log(`${s.id}\n  file: ${s.file}\n  kind: ${s.kind}\n`));
'
```

Look for:
- `completeTask` function (our target)
- `Task` interface
- `task-store module` class
- `TaskEvent` or similar (if exists)
- Any event publisher pattern

### Step 1.3: Identify Our Primary Target

Set the target symbol:

```bash
TARGET='typescript:src/domain/task-service.ts:completeTask'
```

This is the stable ID we'll use for all downstream operations.

---

## Phase 2: Impact Analysis & Graph Walking

### Step 2.1: Trace Direct and Indirect Impact

This is the core **graph-walking** step. Cortex will find:
- What calls `completeTask`?
- What does `completeTask` call internally?
- What are the event/data flow implications?
- What files touch subscriber logic?

```bash
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction both \
  --max-depth 3
```

**What to look for in the output:**

```json
{
  "target": "typescript:src/domain/task-service.ts:completeTask",
  "directImpact": [
    // Immediate callers and callees
    "typescript:src/db/task-store.ts:saveTask",
    "typescript:src/api/tasks.ts:completeTaskHandler"
  ],
  "indirectImpact": [
    // Second-order effects
    "typescript:src/events/task-events.ts:publish",
    "typescript:examples/task-service/scenarios/task-service.scenario.ts:runTaskServiceScenario"
  ],
  "requiredContext": [
    // Symbols you MUST understand to change this safely
    "typescript:src/domain/task-service.ts:Task",
    "typescript:src/events/task-events.ts:TaskEvent",
    "typescript:src/events/task-events.ts:publishTaskCompleted"
  ],
  "riskLevel": "medium",
  "warnings": [
    "completeTask calls external subscribers synchronously",
    "No retry logic present; failure blocks completion"
  ]
}
```

**Interpretation:**
- `directImpact` = code directly related to change
- `indirectImpact` = secondary effects (UI updates, downstream systems)
- `requiredContext` = symbols you must understand
- `riskLevel` = change magnitude
- `warnings` = architectural concerns to address

### Step 2.2: Manual Graph Inspection (Advanced)

For deeper analysis, inspect the graph JSON directly:

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const indexes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/indexes.json", "utf8"));

const target = "typescript:src/domain/task-service.ts:completeTask";
const outgoing = edges.filter(e => e.source === target);
const incoming = edges.filter(e => e.target === target);

console.log(`\n=== CALLING ${target} ===`);
incoming.forEach(e => {
  const caller = nodes.find(n => n.id === e.source);
  console.log(`  ${e.source} (${e.kind})`);
});

console.log(`\n=== CALLED BY ${target} ===`);
outgoing.forEach(e => {
  const callee = nodes.find(n => n.id === e.target);
  console.log(`  ${e.target} (${e.kind})`);
});

console.log(`\n=== CONTAINMENT (what file/class contains this?) ===`);
const parent = nodes.find(n => n.id === target.split(":").slice(0, -1).join(":"));
if (parent) console.log(`  Contained in: ${parent.id}`);
'
```

This gives you the **raw graph topology** for your change.

---

## Phase 3: Role-Based Context Building

Cortex supports **multiple contexts for different roles** in your team. Each role sees only authorized, relevant code.

### Step 3.1: Analyst Context (Discovery Phase)

**Role:** The analyst who understands the problem but shouldn't modify code yet.

**Capability:** Read-only access to understand subscriber patterns, event design, and impact.

Create the capability token:

```bash
cat > examples/task-service/.cortex/capabilities/analyst.json <<'EOF'
{
  "token_id": "cap_task_service_analyst",
  "actor": "agent:cortex-analyst",
  "issued_by": "human:example",
  "issued_at": "2026-05-01T00:00:00.000Z",
  "expires_at": "2099-01-01T00:00:00.000Z",
  "grants": [
    {
      "operation": "read",
      "resources": [
        "**/*.ts",
        "memory:*"
      ]
    },
    {
      "operation": "trace_impact",
      "resources": ["**"]
    }
  ],
  "constraints": {
    "network": "deny",
    "shell": "deny",
    "denied_paths": ["**/.env", "**/secrets/**"]
  }
}
EOF
```

Build analyst context:

```bash
node cli/index.js context "Understand task completion event requirements" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/analyst.json \
  --out examples/task-service/.cortex/context/analyst-discovery.json
```

**What the analyst sees:**
- All task-related code (read-only)
- Impact trace results
- Current event patterns
- Tests for task completion

**What the analyst doesn't see:**
- Ability to propose patches (no `propose_patch` grant)
- Network/shell access (denied in constraints)
- Secrets or config files (denied_paths)

### Step 3.2: Developer Context (Implementation Phase)

**Role:** The developer who will implement the feature.

**Capability:** Write access to task-service, event definitions, and tests.

```bash
cat > examples/task-service/.cortex/capabilities/developer.json <<'EOF'
{
  "token_id": "cap_task_service_developer",
  "actor": "agent:cortex-developer",
  "issued_by": "human:example",
  "issued_at": "2026-05-01T00:00:00.000Z",
  "expires_at": "2099-01-01T00:00:00.000Z",
  "grants": [
    {
      "operation": "read",
      "resources": ["**/*.ts", "**/*.json", "memory:*"]
    },
    {
      "operation": "trace_impact",
      "resources": ["**"]
    },
    {
      "operation": "propose_patch",
      "resources": [
        "src/domain/**",
        "src/api/**",
        "src/tests/**"
      ]
    }
  ],
  "constraints": {
    "max_files_changed": 10,
    "max_diff_lines": 500,
    "network": "deny",
    "shell": "deny",
    "denied_paths": ["**/.env", "**/secrets/**", "src/events/**"],
    "verification_required": ["npm test"]
  },
  "human_approval_required": true
}
EOF
```

Build developer context:

```bash
node cli/index.js context "Implement task completed event emission" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/developer.json \
  --out examples/task-service/.cortex/context/developer-implementation.json
```

**What the developer sees:**
- Domain models (Task, TaskEvent, etc.)
- Application logic (task workflow)
- Tests and fixtures
- Impact trace on completion handlers
- Approved memory from previous similar changes

**What the developer doesn't see:**
- Event module details (task-events implementation)
- Secrets/config
- Cannot propose patches to infrastructure

### Step 3.3: Reviewer Context (Verification Phase)

**Role:** The reviewer who audits the change.

**Capability:** Same read as analyst + visibility into proposals but no write.

```bash
cat > examples/task-service/.cortex/capabilities/reviewer.json <<'EOF'
{
  "token_id": "cap_task_service_reviewer",
  "actor": "agent:cortex-reviewer",
  "issued_by": "human:example",
  "issued_at": "2026-05-01T00:00:00.000Z",
  "expires_at": "2099-01-01T00:00:00.000Z",
  "grants": [
    {
      "operation": "read",
      "resources": ["**/*.ts", "**/*.json", "memory:*"]
    },
    {
      "operation": "trace_impact",
      "resources": ["**"]
    }
  ],
  "constraints": {
    "network": "deny",
    "shell": "deny",
    "denied_paths": ["**/.env", "**/secrets/**"]
  }
}
EOF
```

Build reviewer context:

```bash
node cli/index.js context "Review proposed task event changes" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/reviewer.json \
  --memory examples/task-service/.cortex/memory \
  --out examples/task-service/.cortex/context/reviewer-audit.json
```

**What the reviewer sees:**
- Everything the developer saw (for context)
- Approved memory (patterns and decisions)
- Cannot propose changes themselves

---

## Phase 4: Iterative Proposals & Implementation

### Step 4.1: Create Discovery Proposal (Analyst)

The analyst creates an **evidence-first proposal** with zero code changes—just analysis.

```bash
node cli/index.js propose "Understand task completion event requirements" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/analyst.json \
  --out-dir examples/task-service/.cortex/proposals
```

This generates:
- `request.json` – analysis question
- `context-pack.json` – relevant task-service code
- `evidence.json` – impact trace
- **No patch** (analyst role has no `propose_patch`)

**Proposal ID:** Look for output showing proposal-id, e.g., `prop_discovery_00001`

Store it:

```bash
DISCOVERY_PROP='prop_discovery_00001'  # Replace with actual ID
```

Inspect the discovery evidence:

```bash
cat "examples/task-service/.cortex/proposals/$DISCOVERY_PROP/evidence.json" | head -50
```

**What it shows:**
- Current task completion paths
- Subscriber notification mechanism
- Files that must change
- Risk factors

### Step 4.2: Create Implementation Proposal (Developer)

The developer creates a proposal with actual patch suggestions.

```bash
node cli/index.js propose "Implement task completed event emission" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/developer.json \
  --out-dir examples/task-service/.cortex/proposals
```

This generates:
- `request.json` – implementation plan
- `context-pack.json` – authorized files
- `evidence.json` – impact and required changes
- `verification.json` – suggested tests
- `approval.json` – empty (awaiting human decision)
- `memory-update.proposed.json` – proposed pattern to remember

Store it:

```bash
IMPL_PROP='prop_implementation_00001'  # Replace with actual ID
```

### Step 4.3: Inspect The Proposal Artifacts

**Request:**

```bash
cat "examples/task-service/.cortex/proposals/$IMPL_PROP/request.json"
```

Shows what was being asked.

**Evidence:**

```bash
cat "examples/task-service/.cortex/proposals/$IMPL_PROP/evidence.json" | jq .
```

Shows trace-impact, affected symbols, and risk calculation.

**Verification:**

```bash
cat "examples/task-service/.cortex/proposals/$IMPL_PROP/verification.json"
```

Suggested tests and checks:

```json
{
  "verification_strategy": "npm test",
  "suggested_tests": [
    "completeTask emits TaskCompleted event",
    "subscribers still receive events",
    "event contains correct task data",
    "malformed events are rejected"
  ]
}
```

**Proposed Memory:**

```bash
cat "examples/task-service/.cortex/proposals/$IMPL_PROP/memory-update.proposed.json"
```

What should be learned if this is approved:

```json
{
  "type": "implementation_pattern",
  "scope": ["src/domain/task-service.ts"],
  "claim": "Task events are emitted synchronously during completion; subscribers must be idempotent.",
  "source_proposal": "prop_implementation_00001",
  "context": {
    "previous_pattern": "Direct subscriber method calls",
    "new_pattern": "Event emission with subscriber adaptation",
    "rationale": "Reduce coupling; enable external system integration"
  }
}
```

---

## Phase 5: Human Approval & Decision

### Step 5.1: Human Review The Proposal

A human (or human-authorizing agent) reviews:
1. The change request
2. The evidence (what code is affected)
3. The verification plan (tests that must pass)
4. Any noted risks

### Step 5.2: Approve The Proposal

Open the approval stub:

```bash
cat "examples/task-service/.cortex/proposals/$IMPL_PROP/approval.json"
```

Edit it to approve:

```bash
cat > "examples/task-service/.cortex/proposals/$IMPL_PROP/approval.json" <<'EOF'
{
  "proposal_id": "prop_implementation_00001",
  "status": "approved",
  "decision": "approved",
  "decision_id": "approval_00001",
  "decided_by": "human:example",
  "decided_at": "2026-05-01T10:30:00.000Z",
  "notes": "Approved. Event emission is the right pattern for task completion. Ensure subscriber idempotency tests pass."
}
EOF
```

---

## Phase 6: Verification & Local Tests

### Step 6.1: Run Suggested Verification

The proposal recommended verification steps. Follow them:

```bash
cd examples/task-service
npm test 2>&1 | head -50
```

**Check for:**
- ✅ Task completion tests pass
- ✅ Subscriber notification tests pass
- ✅ New event emission tests pass
- ❌ Any failures block approval

### Step 6.2: Dry-Run Impact Validation

Trace the impact again with the same target to ensure everything still parses:

```bash
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction both
```

---

## Phase 7: Accept Approved Memory

### Step 7.1: Persist The Decision

Once tests pass and human approves, accept the memory:

```bash
node cli/index.js memory accept "$IMPL_PROP" \
  --proposals examples/task-service/.cortex/proposals \
  --memory examples/task-service/.cortex/memory
```

This writes to:
```txt
examples/task-service/.cortex/memory/accepted-memory.jsonl
examples/task-service/.cortex/proposals/$IMPL_PROP/memory-accepted.json
```

Verify it was accepted:

```bash
cat examples/task-service/.cortex/memory/accepted-memory.jsonl | tail -1 | jq .
```

### Step 7.2: Tag The Memory For Reuse

The memory system automatically scopes learned patterns. Future features requesting a context pack with the same task will see this pattern:

```bash
node cli/index.js context "Add a new task event type" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/developer.json \
  --memory examples/task-service/.cortex/memory \
  --out examples/task-service/.cortex/context/next-feature.json
```

Inspect what memory is included:

```bash
cat examples/task-service/.cortex/context/next-feature.json | jq '.included.memory'
```

It will now show:
- The previous pattern (event emission during completion)
- Idempotency requirement
- Subscriber adaptation pattern
- Rationale and constraints

---

## Phase 8: Next Feature: Reusing Learned Memory

### Step 8.1: New Request

**New Feature:** "When a task fails, emit a 'TaskFailed' event following the same pattern as TaskCompleted."

### Step 8.2: Build Context With Memory

The developer now builds context **aware of the memory from Phase 7**:

```bash
node cli/index.js context "Implement task failed event emission" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/developer.json \
  --memory examples/task-service/.cortex/memory \
  --out examples/task-service/.cortex/context/task-failed-feature.json
```

### Step 8.3: Inspect Reused Memory

```bash
cat examples/task-service/.cortex/context/task-failed-feature.json | jq '.included.memory'
```

Output shows:

```json
{
  "memory": [
    {
      "id": "mem_implementation_pattern_00001",
      "type": "implementation_pattern",
      "claim": "Task events are emitted synchronously during completion; subscribers must be idempotent.",
      "source_proposal": "prop_implementation_00001",
      "decided_by": "human:example",
      "approved": true
    }
  ]
}
```

**Advantage:** The developer **now knows** that task events follow a synchronous, subscriber-adaptation pattern. No need to debate the arch again.

### Step 8.4: Propose Task-Failed Following The Pattern

```bash
node cli/index.js propose "Implement task failed event emission" \
  --target "typescript:src/domain/task-service.ts:failTask" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/developer.json \
  --out-dir examples/task-service/.cortex/proposals
```

The proposal's evidence now includes a reference to the approved pattern:

```json
{
  "applicablePreviousDecisions": [
    "Task events must be emitted synchronously",
    "Subscribers must be idempotent"
  ],
  "sourceProposals": ["prop_implementation_00001"]
}
```

---

## Command Reference

### Analysis & Discovery

```bash
# Analyze a repo into graph artifacts
node cli/index.js analyze <repoPath> --out <dir>

# Trace impact from a symbol
node cli/index.js trace-impact <symbol> \
  --graph <graphDir> \
  --direction both \
  --max-depth 3
```

### Context Building (Role-Based)

```bash
# Build scoped context for a role
node cli/index.js context "<task>" \
  --graph <graphDir> \
  --capability <tokenFile> \
  --memory <memoryDir> \
  --out <packFile>
```

### Proposals (Evidence-First)

```bash
# Create proposal with evidence, verified by capability
node cli/index.js propose "<task>" \
  --target <symbol> \
  --graph <graphDir> \
  --capability <tokenFile> \
  --out-dir <proposalDir>
```

### Memory (Durable Learning)

```bash
# Accept approved proposal into durable memory
node cli/index.js memory accept <proposalId> \
  --proposals <proposalDir> \
  --memory <memoryDir>

# List accepted memory
node cli/index.js memory list --memory <memoryDir>
```

---

## Key Concepts Summary

| Concept | Purpose | Example |
|---------|---------|---------|
| **Graph** | Semantic map of repo (nodes = code, edges = relationships) | Find all callers of `completeTask` |
| **Symbol ID** | Stable identifier for code element | `typescript:src/domain/task-service.ts:completeTask` |
| **Trace Impact** | Graph walk to find affected code | What breaks if we change `completeTask`? |
| **Capability Token** | Scoped authorization (who, what, where, when) | Agent can read domain/ but not infrastructure/ |
| **Context Pack** | Authorized + relevant code for a task | Include only files developer can touch |
| **Proposal** | Evidence-first change request (what + why + proof) | "Change TaskCompleted emission; evidence: impact trace" |
| **Memory** | Approved decision (tied to proposal + human decision) | "Task events are synchronous + must be idempotent" |

---

## Anti-Patterns: What NOT To Do

❌ **Don't:** Use generic LLM context ("read the whole repo")
✅ **Do:** Build role-based context with capabilities

❌ **Don't:** Make changes without tracing impact first
✅ **Do:** Run trace-impact before proposing

❌ **Don't:** Accept proposals without human review
✅ **Do:** Gate with explicit approval.json edits

❌ **Don't:** Forget approved memory for next feature
✅ **Do:** Include `--memory` in context packs

❌ **Don't:** Over-authorize capabilities
✅ **Do:** Scope tokens to minimum necessary (denied_paths, max_files_changed, constraints)

---

## Troubleshooting

### Proposal blocked by policy?
Check capability token grants:
```bash
cat <tokenFile> | jq '.grants'
```
Add missing operations or resources.

### Can't find a symbol in graph?
Search by file or function name:
```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const found = nodes.filter(n => n.id.includes("completeTask"));
console.log(found.map(n => n.id));
'
```

### Memory not appearing in context pack?
Verify memory was accepted:
```bash
cat examples/task-service/.cortex/memory/accepted-memory.jsonl | wc -l
```
Verify capability token grants `memory:*` read:
```bash
cat <tokenFile> | jq '.grants[] | select(.operation == "read") | .resources'
```

---

## Next Steps

This playbook shows **current capabilities** (v0.1.1).

The **target state** adds:

- Generated tool specs (deterministic, repo-specific tool libraries)
- Automated verification execution (run tests, build checks without shell)
- Patch application and diff review
- Multi-proposal workflows (sequential dependent changes)
- Continuous memory refinement (adjust memory based on PR feedback)

Stay tuned for updates as Cortex evolves.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
