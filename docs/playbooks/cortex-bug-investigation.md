# Cortex Bug Investigation Playbook

This playbook demonstrates how to use Cortex's **graph walking and impact tracing** to find root causes and scope bug fixes with precision.

The key insight: **The graph is your debugger for code relationships.** Trace backwards from symptoms to root cause; trace forward to find all affected code.

---

## Scenario

**Bug Report:** "Task completion notification is failing for 10% of tasks. The failure is silent—no error logging, and the task still marks complete. Some external systems aren't being notified."

**Investigation Goal:**
1. Find where the notification happens
2. Find where errors might be swallowed
3. Identify all affected code paths
4. Scope the fix to only what's broken
5. Verify the fix doesn't introduce regressions

**Cortex Solution:** Trace backwards from notification code to find root cause; trace forward to find all affected paths.

---

## Phase 1: Locate Bug Manifestation

### Step 1.1: Analyze Repository

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

### Step 1.2: Find Notification Code

Search for notification-related symbols:

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));

const notifyNodes = nodes.filter(n => 
  n.id.toLowerCase().includes("notify") || 
  n.id.toLowerCase().includes("subscriber") ||
  n.id.toLowerCase().includes("event") ||
  n.id.toLowerCase().includes("publish")
);

console.log("=== NOTIFICATION-RELATED SYMBOLS ===");
notifyNodes.forEach(n => {
  console.log(`${n.id}`);
  console.log(`  file: ${n.file}`);
  console.log(`  kind: ${n.kind}`);
});
'
```

Expected output might include:
```
typescript:src/domain/task-service.ts:completeTask
typescript:src/events/task-events.ts:publishTaskCompleted
typescript:src/events/task-events.ts:subscribeToTaskEvents
```

### Step 1.3: Set Investigation Target

Pick the notification function:

```bash
TARGET='typescript:src/events/task-events.ts:publishTaskCompleted'
```

---

## Phase 2: Root Cause Investigation via Backward Tracing

### Step 2.1: Find What Calls The Broken Function

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));

const target = "typescript:src/events/task-events.ts:publishTaskCompleted";
const callers = edges.filter(e => e.target === target && e.kind === "call");

console.log(`=== WHO CALLS publishTaskCompleted ===`);
callers.forEach(caller => {
  const source = nodes.find(n => n.id === caller.source);
  console.log(`${caller.source}`);
  console.log(`  file: ${source.file}`);
  console.log(`  kind: ${source.kind}`);
});

if (callers.length === 0) {
  console.log("No direct callers found! Check for dynamic calls.");
}
'
```

### Step 2.2: Trace Backward to Find Error-Swallowing Try/Catch

Look for try-catch blocks in callers:

```bash
# Search for error handling patterns near notification calls
grep -r "publishTaskCompleted\|subscribeToTaskEvents\|publish(" examples/task-service/src --include="*.ts" -B 2 -A 2
```

Look for:
```typescript
try {
  publishTaskCompleted(event);
} catch (error) {
  // Silently swallows the error!
  console.log("skip");  // ← ROOT CAUSE
}
```

### Step 2.3: Full Backward Trace

Trace from publishTaskCompleted backwards through call stack:

```bash
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction backward \
  --max-depth 5 > examples/task-service/.cortex/bug-investigation/backward-trace.json

cat examples/task-service/.cortex/bug-investigation/backward-trace.json | jq '.'
```

This shows:
- Direct callers (task-service.ts:completeTask)
- Who calls those (tasks.ts)
- Who calls those (REST endpoints, tests)
- **The full call stack**

### Step 2.4: Hypothesize Root Cause

Based on backward trace, hypothesize:

```bash
cat > examples/task-service/.cortex/bug-investigation/root-cause-hypothesis.md <<'EOF'
# Root Cause Hypothesis

## Bug Manifestation
- 10% of task completion notifications fail silently
- Task marked complete but external systems not notified
- No error logging

## Trace Analysis

### Backward Path
completeTask()
  → try-catch around publishTaskCompleted()
    → catch silently swallows errors
      → Missing re-throw or logging

### Call Stack
REST /api/tasks/complete
  → tasks.completeTaskHandler()
    → task-service.completeTask()
      → publishTaskCompleted()
        → ERROR SWALLOWED HERE

## Root Cause Assessment

**Likely:** Error in try-catch block
- completeTask() calls publishTaskCompleted() in try-catch
- catch block suppresses errors with just console.log
- When subscriber is unavailable, error is silently eaten

**Suspected Code:**
```typescript
try {
  publishTaskCompleted(event);  // Might throw on network error
} catch (error) {
  console.log("Warning: notification failed");  // Not logging actual error!
  // Task is still marked complete anyway
  // External system has no idea task completed
}
```

## Evidence
1. Backward trace shows publishTaskCompleted wrapped in task-service.completeTask()
2. Call happens in error-prone context (subscriber list iteration?)
3. No error propagation after notification fails
4. Task completion proceeds regardless

EOF

cat examples/task-service/.cortex/bug-investigation/root-cause-hypothesis.md
```

---

## Phase 3: Forward Impact Analysis (Scope of Fix)

### Step 3.1: Find All Calls to publishTaskCompleted

Now trace **forward** from publishTaskCompleted to find all code that depends on it working:

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));

const target = "typescript:src/events/task-events.ts:publishTaskCompleted";
const outgoing = edges.filter(e => e.source === target);

console.log("\n=== WHAT publishTaskCompleted CALLS (Dependencies) ===");
outgoing.forEach(call => {
  const targetNode = nodes.find(n => n.id === call.target);
  if (targetNode) {
    console.log(`  → ${call.target}`);
  }
});

// Find what calls publishTaskCompleted
const incoming = edges.filter(e => e.target === target && e.kind === "call");
console.log("\n=== WHAT CALLS publishTaskCompleted (Dependents) ===");
incoming.forEach(call => {
  const caller = nodes.find(n => n.id === call.source);
  if (caller) {
    console.log(`  ← ${call.source}`);
  }
});
'
```

### Step 3.2: Trace Forward to Understand Impact

```bash
# Find what DEPENDS on successful notification
CALLER='typescript:src/domain/task-service.ts:completeTask'

node cli/index.js trace-impact "$CALLER" \
  --graph examples/task-service/.cortex/graph \
  --direction forward \
  --max-depth 4 > examples/task-service/.cortex/bug-investigation/forward-trace.json

cat examples/task-service/.cortex/bug-investigation/forward-trace.json | jq '.indirectImpact'
```

This shows:
- What REST endpoints call completeTask
- What UI components trigger completion
- What tests verify notification
- **All the blast radius of broken notifications**

### Step 3.3: Identify Affected Tests

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const edges = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/edges.json", "utf8"));

// Find tests that cover notification
const testFiles = nodes.filter(n => n.file.includes(".test.ts"));
const testSymbols = nodes.filter(n => n.kind === "test" || n.id.includes(".test."));

console.log("=== TEST FILES THAT SHOULD COVER NOTIFICATIONS ===");
testFiles.slice(0, 10).forEach(t => {
  const testCalls = edges.filter(e => 
    e.source.includes(t.id) && 
    (e.target.includes("notify") || e.target.includes("subscriber"))
  );
  if (testCalls.length > 0) {
    console.log(`${t.file} - ${testCalls.length} tests cover notification`);
  }
});
'
```

---

## Phase 4: Create Bug Fix Proposal

### Step 4.1: Create Debugger Capability

Bug fixers need write access to the affected code:

```bash
cat > examples/task-service/.cortex/capabilities/debugger.json <<'EOF'
{
  "token_id": "cap_bug_debugger_001",
  "actor": "agent:cortex-debugger",
  "issued_by": "human:example",
  "issued_at": "2026-05-01T00:00:00.000Z",
  "expires_at": "2099-01-01T00:00:00.000Z",
  "grants": [
    {
      "operation": "read",
      "resources": ["src/**", "**/*.ts"]
    },
    {
      "operation": "trace_impact",
      "resources": ["**"]
    },
    {
      "operation": "propose_patch",
      "resources": [
        "src/domain/**",
        "src/events/task-events.ts",
        "src/tests/**"
      ]
    }
  ],
  "constraints": {
    "max_files_changed": 5,
    "max_diff_lines": 200,
    "verification_required": ["npm test"],
    "network": "deny",
    "shell": "deny"
  },
  "human_approval_required": true
}
EOF
```

### Step 3.2: Create Bug Fix Proposal

```bash
mkdir -p examples/task-service/.cortex/bug-investigation

TARGET='typescript:src/events/task-events.ts:publishTaskCompleted'

node cli/index.js propose "Fix silent failure in task completion notifications" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/.cortex/capabilities/debugger.json \
  --out-dir examples/task-service/.cortex/bug-investigation/proposals
```

Capture proposal:

```bash
BUG_PROP='prop_bug_fix_00001'
```

### Step 4.3: Document Fix Strategy

```bash
cat > "examples/task-service/.cortex/bug-investigation/proposals/$BUG_PROP/fix-strategy.md" <<'EOF'
# Bug Fix Strategy

## Problem
publishTaskCompleted() failures are silently swallowed in completeTask() try-catch block.

## Root Cause
```typescript
// BROKEN: In completeTask()
try {
  publishTaskCompleted(event);
} catch (error) {
  console.log("Warning: notification failed");  // ← Silently swallows
  // continues anyway
}
```

## Fix

### Option A: Throw and Let Caller Handle (Recommended)
```typescript
// In completeTask()
try {
  publishTaskCompleted(event);
} catch (error) {
  logger.error("Task completion notification failed", { taskId, error });
  throw error;  // ← Propagate to caller
}

// Caller (tasks handler) must decide: retry or fail complete?
```

### Option B: Retry with Circuit Breaker
```typescript
// In publishTaskCompleted()
const maxRetries = 3;
let lastError;
for (let i = 0; i < maxRetries; i++) {
  try {
    await publishEvent(event);
    return;
  } catch (error) {
    lastError = error;
    await delay(exponentialBackoff(i));
  }
}
logger.error("Notification failed after retries", { lastError });
throw lastError;
```

## Impact Assessment
- **Files changed:** 2-3 (task-service.ts, test files)
- **Tests affected:** 4-5 tests that verify notification behavior
- **Behavior change:** Failures now logged + thrown (previously silent)
- **Backward compat:** Callers may not expect thrown errors (REVIEW)

## Verification
```bash
npm test -- --grep "publishTaskCompleted|completeTask"
# Must pass ALL tests related to notification
```

## Risk: Potential Regression
If callers don't handle thrown errors, completion might fail. But that's BETTER than silent failure.

EOF
```

---

## Phase 5: Testing & Verification

### Step 5.1: Verify Tests Catch This Bug

```bash
cat > examples/task-service/.cortex/bug-investigation/test-verification.sh <<'EOF'
#!/bin/bash

echo "=== VERIFICATION: Test Coverage for Notifications ==="

# Find all tests that mention notification
echo "Tests mentioning 'notify':"
grep -r "test.*notify\|it.*notify\|describe.*notify" \
  examples/task-service/src/tests --include="*.ts" | wc -l

# Find all tests that mention subscribers
echo "Tests mentioning 'subscriber':"
grep -r "test.*subscriber\|it.*subscriber" \
  examples/task-service/src/tests --include="*.ts" | wc -l

# Find all tests touching publishTaskCompleted function
echo ""
echo "Tests that directly call publishTaskCompleted():"
grep -r "publishTaskCompleted\|publishTaskCompleted" \
  examples/task-service/src/tests --include="*.ts"

echo ""
echo "=== RUN AFFECTED TESTS ==="
cd examples/task-service
npm test -- --grep "notification|subscriber" 2>&1 | tail -20

EOF

chmod +x examples/task-service/.cortex/bug-investigation/test-verification.sh
bash examples/task-service/.cortex/bug-investigation/test-verification.sh
```

### Step 5.2: Add Regression Test

```bash
cat > examples/task-service/.cortex/bug-investigation/regression-test.md <<'EOF'
# Regression Test: Silent Notification Failure

## Test Name
`should fail task completion if notification fails (not silent)`

## Scenario
1. Task in "active" status
2. completeTask() called
3. publishTaskCompleted() throws error
4. completeTask() should propagate error (not silent)
5. Task status should NOT change

## Implementation
```typescript
test("completeTask should fail if publishTaskCompleted throws", async () => {
  const mockSubscriber = mock(() => {
    throw new Error("Subscriber unreachable");
  });
  
  const task = { id: "123", status: "active" };
  
  expect(() => {
    completeTask(task, { publishTaskCompleted: mockSubscriber });
  }).toThrow("Subscriber unreachable");
  
  // Task should NOT have status changed
  expect(task.status).toBe("active");
  expect(logger.error).toHaveBeenCalledWith(
    "Task completion notification failed",
    expect.objectContaining({ taskId: "123" })
  );
});
```

## Why This Test Catches The Bug
- Before fix: Test would PASS (error silently swallowed)
- After fix: Test CATCHES thrown error correctly
- Prevents regression: Future changes can't silently swallow errors

EOF
```

---

## Phase 6: Accept Bug Fix Memory

### Step 6.1: Document Pattern to Prevent Recurrence

```bash
cat > "examples/task-service/.cortex/bug-investigation/proposals/$BUG_PROP/memory-update.proposed.json" <<'EOF'
{
  "id": "mem_notification_bug_001",
  "type": "bug_pattern",
  "scope": ["src/domain/task-service.ts", "src/events/task-events.ts"],
  "claim": "Notification failures in task-service were silently swallowed; now properly logged and propagated",
  "pattern": {
    "name": "Silent Error in Notification Code",
    "antipattern": [
      "try-catch around critical notification",
      "catch block has minimal logging",
      "execution continues despite error",
      "no return value indicates success/failure"
    ],
    "symptoms": [
      "Silent failures in production",
      "Downstream systems don't know about completed tasks",
      "No error logs to investigate",
      "Intermittent 10% failure rate"
    ]
  },
  "fix": {
    "strategy": "Propagate errors + rich logging",
    "implementation": "Throw errors, log with context, let caller decide retry policy",
    "verification": "Test that errors are thrown and logged"
  },
  "prevention": [
    "Always log errors before catching",
    "Use error context: task ID, subscriber name, etc",
    "Don't silently continue; throw to caller",
    "Test both success and failure paths"
  ],
  "source_proposal": "prop_bug_fix_00001",
  "discovered_date": "2026-05-01"
}
EOF
```

### Step 6.2: Accept Memory

```bash
node cli/index.js memory accept "$BUG_PROP" \
  --proposals examples/task-service/.cortex/bug-investigation/proposals \
  --memory examples/task-service/.cortex/memory
```

---

## Key Bug Investigation Patterns

| Pattern | How Cortex Helps |
|---------|-----------------|
| **Backward trace** | Find root cause by tracing callers |
| **Forward trace** | Find all affected code |
| **Error handler detection** | Find try-catch blocks via edges |
| **Test coverage** | Find tests related to buggy code |
| **Impact radius** | Understand blast zone of fix |
| **Regression prevention** | Memory captures bug pattern |

---

## Bug Investigation Workflow

```
1. Bug Report (symptom)
   ↓
2. Locate Manifestation (find the broken code)
   ↓
3. Backward Trace (find root cause)
   ↓
4. Root Cause Hypothesis (document theory)
   ↓
5. Forward Trace (find all affected code)
   ↓
6. Scope Fix (identify files to change)
   ↓
7. Verify Tests (ensure test coverage)
   ↓
8. Propose Fix (with evidence)
   ↓
9. Verify (run tests)
   ↓
10. Accept Memory (prevent recurrence)
```

---

## Anti-Patterns

❌ Fix bug without understanding call stack
✅ Trace backward to root cause first

❌ Fix just the symptom, not root cause
✅ Use backward trace to find actual problem

❌ Fix without checking all affected code
✅ Forward trace to find complete impact

❌ Skip tests for "obvious" bugs
✅ Test both successful and error paths

❌ Forget to document bug pattern
✅ Accept into memory for prevention

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
