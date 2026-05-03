# Cortex Refactoring Safety Playbook

This playbook shows how to use Cortex's **impact tracing and evidence** to safely refactor large codebases with confidence.

The key insight: **Never refactor blind.** Use the graph to map change scope, prove safety, and document decisions.

---

## Scenario

**Refactoring Goal:** The task-service uses an in-memory event publishing/subscription pattern. We want to consolidate the publishing boundary behind a single `EventPublisher` abstraction to reduce coupling and enable future event queuing.

**Challenge:** Subscribers rely on this pattern; one mistake breaks task completion, notifications, and integrations.

**Cortex Solution:** Trace all usages, build evidence, propose the refactor with full impact context, get approval, and learn the pattern for future similar work.

---

## Phase 1: Discover All Usages With Graph Walking

### Step 1.1: Find the Target Pattern

Instead of grepping, use the graph to find all places that match the old pattern:

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Inspect All Subscriber-Related Symbols

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));

// Find all symbols calling publishTaskCompleted
const subscriberNodes = nodes.filter(n => n.id.includes("publishTaskCompleted"));
console.log("=== SUBSCRIBER CODE LOCATIONS ===");
subscriberNodes.forEach(n => {
  console.log(`${n.id} in ${n.file}`);
  
  // Find what calls this node
  const callers = edges.filter(e => e.target === n.id && e.kind === "call");
  console.log(`  Called from: ${callers.map(c => c.source).join(", ")}`);
});
'
```

This gives you **every usage** without manual searching.

### Step 1.3: Map Refactoring Scope

Create a scope document identifying:
- Files to modify
- Symbols to rename/consolidate
- Risk zones (tests, integrations)

```bash
mkdir -p examples/task-service/.cortex/refactor-plan
cat > examples/task-service/.cortex/refactor-plan/scope.md <<'EOF'
# Refactoring Scope: publishTaskCompleted → EventPublisher

## Files To Modify
- src/domain/task-service.ts (completeTask)
- src/db/task-store.ts (saveTask)
- src/api/tasks.ts (emit pattern)
- src/events/task-events.ts (consolidate)
- src/scenarios/task-service.scenario.ts (update mocks)

## Patterns
- Old: Direct function calls `publishTaskCompleted(event)`
- New: `EventPublisher.emit(event)` via DI

## Risk Level
- HIGH: Subscribers are synchronous; failures block core operations
- MEDIUM: Tests provide good coverage
- LOW: No external APIs depend on subscriber timing
EOF
```

### Step 1.4: Select Primary Target Symbol

Pick one usage as the primary impact target:

```bash
TARGET='typescript:src/domain/task-service.ts:completeTask'
```

---

## Phase 2: Prove Safety With Impact Traces

### Step 2.1: Deep Trace From Primary Target

Trace outward and backward to find all affected code:

```bash
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction both \
  --max-depth 5 > examples/task-service/.cortex/refactor-plan/impact-primary.json

cat examples/task-service/.cortex/refactor-plan/impact-primary.json | jq .
```

Look for:
- `riskLevel` (should be elevated for core service)
- `warnings` (subscriber sync behavior, no retry logic)
- `requiredContext` (what must stay the same)

### Step 2.2: Trace Secondary Targets (Other publishTaskCompleted Usages)

For each file calling the old pattern:

```bash
OTHER_TARGET='typescript:src/db/task-store.ts:saveTask'

node cli/index.js trace-impact "$OTHER_TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction both \
  --max-depth 5 > examples/task-service/.cortex/refactor-plan/impact-secondary.json
```

Compare risk levels:
- If primary is HIGH risk, secondary might be MEDIUM
- If all are HIGH, refactor has broader impact → need more careful review

### Step 2.3: Create Safety Evidence Document

Summarize the traces into a safety matrix:

```bash
cat > examples/task-service/.cortex/refactor-plan/safety-evidence.md <<'EOF'
# Refactoring Safety Evidence

## Impact Analysis

| Location | Risk Level | Callers | Subscribers Affected | Mitigation |
|----------|-----------|---------|---------------------|----------|
| completeTask | HIGH | tasks handler, tests | All event subs | EventPublisher DI; mock in tests |
| saveTask | HIGH | task-service, tests | Task change subs | Same DI pattern |
| tasks handler emit | MEDIUM | completeTask | Downstream | Async-safe message binding |
| subscribers.ts | MEDIUM | Direct calls | N/A | Consolidate to single facade |

## Test Coverage
- Task completion tests: 8 tests covering subscriber notification
- Task persistence tests: 5 tests covering subscriber notification
- Subscriber mock tests: 3 tests for subscription lifecycle

## Verification Strategy
- All existing tests must pass (0 failures)
- Mock EventPublisher in unit tests
- Integration test with real subscribers
- Load/performance test for synchronous emit

## Rollback Plan
- Keep old pattern in place during transition
- Feature flag EventPublisher usage
- Gradual migration
- Old code deleted only after 2 releases with no issues
EOF
```

---

## Phase 3: Build Refactoring Proposal With Evidence

### Step 3.1: Create Refactorer Capability

Refactorers need broad read access and propose_patch on large scope:

```bash
cat > examples/task-service/.cortex/capabilities/refactorer.json <<'EOF'
{
  "token_id": "cap_task_service_refactorer",
  "actor": "agent:cortex-refactorer",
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
        "src/events/**",
        "src/tests/**"
      ]
    }
  ],
  "constraints": {
    "max_files_changed": 15,
    "max_diff_lines": 1000,
    "verification_required": ["npm test", "npm run lint"],
    "network": "deny",
    "shell": "deny",
    "denied_paths": ["**/.env", "**/secrets/**"]
  },
  "human_approval_required": true
}
EOF
```

### Step 3.2: Build Refactorer Context

The refactorer needs:
- All files in refactoring scope
- Impact traces
- Related tests
- Any previous decisions about subscriber patterns

```bash
node cli/index.js context "Refactor publishTaskCompleted to EventPublisher" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/refactorer.json \
  --memory examples/task-service/.cortex/memory \
  --out examples/task-service/.cortex/context/refactor-plan-context.json
```

### Step 3.3: Create Refactoring Proposal

```bash
node cli/index.js propose "Refactor publishTaskCompleted to EventPublisher pattern" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/refactorer.json \
  --out-dir examples/task-service/.cortex/proposals
```

Capture the proposal ID:

```bash
REFACTOR_PROP='prop_refactor_00001'  # Update with actual ID
```

### Step 3.4: Document Refactoring Strategy in Proposal

Check the proposal evidence:

```bash
cat "examples/task-service/.cortex/proposals/$REFACTOR_PROP/evidence.json" | jq '.affectedFiles, .relatedTests'
```

Should show:
- All 5+ files touched
- All subscriber-related tests
- All integration test points

---

## Phase 4: Safety Review & Testing

### Step 4.1: Human Review Checklist

The human reviewer checks:

```bash
cat > examples/task-service/.cortex/refactor-plan/review-checklist.md <<'EOF'
# Refactoring Review Checklist

## Code Safety
- [ ] EventPublisher interface is backward-compatible
- [ ] All subscriber patterns consolidated into EventPublisher
- [ ] No breaking changes to subscriber contract
- [ ] Error handling improved in EventPublisher
- [ ] Logging added for event emission

## Testing
- [ ] All unit tests updated to use EventPublisher mock
- [ ] Integration tests use real EventPublisher
- [ ] Subscriber notification tests still pass
- [ ] Load test verifies sync emission performance
- [ ] Edge case covered: failed subscriber doesn't break completion

## Documentation
- [ ] EventPublisher API documented
- [ ] Migration guide for other uses
- [ ] References updated in READMEs
- [ ] ADR created for this pattern change

## Verification
- [ ] npm test (all green)
- [ ] npm run lint (no warnings)
- [ ] Manual test: task completion triggers subscriber
- [ ] Manual test: rollback works
EOF
```

### Step 4.2: Run Full Test Suite

```bash
cd examples/task-service
npm test 2>&1 | tee ../../.cortex/refactor-plan/test-results.log
```

**Gate:** All tests must pass before approval.

### Step 4.3: Lint & Coverage Check

```bash
npm run lint 2>&1
npm run coverage 2>&1 | tail -20
```

---

## Phase 5: Approval & Memory

### Step 5.1: Approve Refactoring Proposal

Once tests pass:

```bash
cat > "examples/task-service/.cortex/proposals/$REFACTOR_PROP/approval.json" <<'EOF'
{
  "proposal_id": "prop_refactor_00001",
  "status": "approved",
  "decision": "approved",
  "decision_id": "approval_refactor_00001",
  "decided_by": "human:example",
  "decided_at": "2026-05-01T12:00:00.000Z",
  "notes": "Approved. EventPublisher consolidation is correct and well-tested. Reduces duplication and enables future event queuing. All tests pass. Verified rollback plan is feasible."
}
EOF
```

### Step 5.2: Accept Refactoring Memory

```bash
node cli/index.js memory accept "$REFACTOR_PROP" \
  --proposals examples/task-service/.cortex/proposals \
  --memory examples/task-service/.cortex/memory
```

Verify:

```bash
cat examples/task-service/.cortex/memory/accepted-memory.jsonl | tail -1 | jq .
```

Should show memory like:

```json
{
  "id": "mem_refactor_pattern_00001",
  "type": "refactoring_pattern",
  "scope": ["src/**"],
  "claim": "Use EventPublisher pattern for subscriber notifications; consolidates ~5 pattern instances into single facade",
  "rationale": "Reduces duplication, enables queuing, easier testing",
  "constraints": [
    "Subscribers must be idempotent",
    "Sync emission blocks completion on error",
    "All subscribers must be mocked in unit tests"
  ],
  "source_proposal": "prop_refactor_00001",
  "human_decision": "approval_refactor_00001"
}
```

---

## Key Insights: Using Cortex for Safe Refactoring

| Goal | Cortex Tool | Benefit |
|------|------------|---------|
| Find all usages | Graph walking | No manual grep; guaranteed complete |
| Understand scope | Trace impact | Prove scope mathematically |
| Evidence decision | Proposal artifacts | Document exactly what was considered |
| Prevent mistakes | Capability gating | Refactorer can only touch approved scope |
| Test coverage | Risk calculation | Identify under-tested paths before refactor |
| Speed next refactor | Memory system | Reuse proven patterns; skip debate cycle |

---

## Anti-Patterns

❌ Refactor based on grep results alone
✅ Use graph to find all usages, trace impact, then propose

❌ Refactor multiple patterns in one change
✅ Pick one pattern, complete it with full evidence, then move to next

❌ Skip tests when refactoring "simple" code
✅ Trace impact first; complexity is hidden in dependencies

❌ Forget to document the refactoring decision
✅ Accept into memory so next dev knows why this pattern exists

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
