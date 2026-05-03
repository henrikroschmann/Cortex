# Cortex Memory Evolution Playbook

This playbook demonstrates how **approved decisions accumulate** over time, improving efficiency and consistency across multiple feature releases.

The key insight: **Time-series memory growth.** Each approved decision becomes a learned pattern that speeds up similar future decisions. Memory is gated, versioned, and reviewable.

---

## Scenario

**Timeline:** Building task-service over 3 releases:
- **Release 1.0:** Initial task completion event pattern
- **Release 1.1:** Similar: task failure event pattern (reuses 1.0 memory)
- **Release 1.2:** Different: task delegation pattern (different domain logic, but applies some lessons)

**Goal:** Show how approved decisions from Release 1.0 speed up and guide Release 1.1 and 1.2.

---

## Phase 1: Release 1.0 - Create Initial Memory

### Step 1.1: Analyze Repo (Release 1.0 Initial State)

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex-v1.0 \
  --no-install \
  --skip-repomix
```

### Step 1.2: Design Task Completion Event Pattern (Release 1.0)

Proposal: Create a TaskCompleted event type and emit it during completion.

```bash
mkdir -p examples/task-service/.cortex-v1.0/memory

TARGET='typescript:src/domain/task-service.ts:completeTask'

node cli/index.js propose "Implement task completion event pattern" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex-v1.0/graph \
  --capability examples/task-service/.cortex/capabilities/planner-full.json \
  --out-dir examples/task-service/.cortex-v1.0/proposals
```

### Step 1.3: Approve & Document Decision

```bash
V1_0_PROP='prop_release_1.0_task_completed'

cat > "examples/task-service/.cortex-v1.0/proposals/$V1_0_PROP/approval.json" <<'EOF'
{
  "proposal_id": "prop_release_1.0_task_completed",
  "status": "approved",
  "decision": "approved",
  "decision_id": "release_1.0_task_completion_pattern",
  "decided_by": "human:product-owner",
  "decided_at": "2026-04-01T00:00:00.000Z",
  "notes": "Approved for Release 1.0. Task completion events enable external systems integration without tight coupling. Event emitted synchronously during completion; subscribers must handle failures gracefully."
}
EOF
```

### Step 1.4: Accept Into Memory

```bash
node cli/index.js memory accept "$V1_0_PROP" \
  --proposals examples/task-service/.cortex-v1.0/proposals \
  --memory examples/task-service/.cortex-v1.0/memory
```

### Step 1.5: Version The Memory (Snapshot)

```bash
cat > examples/task-service/.cortex-v1.0/memory/RELEASE-1.0-SNAPSHOT.md <<'EOF'
# Release 1.0 Memory Snapshot

Date: 2026-04-01

## Approved Patterns

### 1. Task Completion Event Pattern
- **Pattern:** Emit TaskCompleted event synchronously during task completion
- **Rationale:** Enable external system integration; reduce tight coupling
- **Implementation:** Call eventPublisher.emit(new TaskCompleted(taskId))
- **Constraints:**
  - Subscribers must be idempotent (task completion not retryable)
  - Sync emission blocks completion if subscriber error (handle gracefully)
  - Event contains: taskId, completedAt, metadata
- **Approved:** Release 1.0
- **Verification:** npm test (all subscribers mock correctly)

## Design Decisions
- Events are domain-level, not infrastructure-level
- Emitted before returning from completeTask() (synchronous)
- No retry logic in event emission (caller's responsibility)

## Files Involved
- src/events/task-events.ts (TaskCompleted definition)
- src/domain/task-service.ts (emit in completeTask)
- src/scenarios/task-service.scenario.ts (subscriber mocks)

EOF

cat examples/task-service/.cortex-v1.0/memory/RELEASE-1.0-SNAPSHOT.md
```

---

## Phase 2: Release 1.1 - Reuse Memory for Similar Feature

### Step 2.1: New Request in Release 1.1

**Feature:** "When a task fails, emit a TaskFailed event following the same pattern as Release 1.0's TaskCompleted."

### Step 2.2: Analyze Updated Repo (Release 1.1)

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex-v1.1 \
  --no-install \
  --skip-repomix
```

### Step 2.3: Copy Memory From Release 1.0

Memory should be carried forward (in real system, would auto-load):

```bash
cp examples/task-service/.cortex-v1.0/memory/accepted-memory.jsonl \
   examples/task-service/.cortex-v1.1/memory/accepted-memory.jsonl
```

### Step 2.4: Build Context Including Previous Memory

```bash
node cli/index.js context "Implement task failed event following Release 1.0 pattern" \
  --graph examples/task-service/.cortex-v1.1/graph \
  --capability examples/task-service/.cortex/capabilities/planner-full.json \
  --memory examples/task-service/.cortex-v1.1/memory \
  --out examples/task-service/.cortex-v1.1/context/task-failed-with-memory.json
```

### Step 2.5: Inspect Reused Memory

```bash
cat examples/task-service/.cortex-v1.1/context/task-failed-with-memory.json | jq '.included.memory'
```

Should show:

```json
{
  "included": {
    "memory": [
      {
        "id": "mem_task_completion_event_pattern",
        "type": "implementation_pattern",
        "claim": "Task completion emits synchronous event to external systems",
        "scope": ["src/domain/**"],
        "source_proposal": "prop_release_1.0_task_completed",
        "approved": true,
        "constraints": [
          "Subscribers must be idempotent",
          "Sync emission blocks if error",
          "Event contains taskId, timestamp"
        ]
      }
    ]
  }
}
```

### Step 2.6: Propose TaskFailed Using Release 1.0 Pattern

```bash
TARGET='typescript:src/domain/task-service.ts:failTask'

node cli/index.js propose "Implement task failed event following Release 1.0 completion pattern" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex-v1.1/graph \
  --capability examples/task-service/.cortex/capabilities/planner-full.json \
  --out-dir examples/task-service/.cortex-v1.1/proposals
```

### Step 2.7: Evidence Includes Reference to Previous Decision

Check the proposal evidence:

```bash
V1_1_PROP='prop_release_1.1_task_failed'

cat "examples/task-service/.cortex-v1.1/proposals/$V1_1_PROP/evidence.json" | jq '.applicablePreviousDecisions'
```

Should show:

```json
{
  "applicablePreviousDecisions": [
    {
      "id": "mem_task_completion_event_pattern",
      "pattern": "Synchronous event emission for domain events",
      "source": "Release 1.0 task completion"
    }
  ],
  "reasoning": "TaskFailed follows same pattern as TaskCompleted: synchronous domain event, idempotent subscribers, same constraints"
}
```

### Step 2.8: Faster Approval Because Pattern Is Known

Review notes:

```bash
cat > "examples/task-service/.cortex-v1.1/proposals/$V1_1_PROP/approval.json" <<'EOF'
{
  "proposal_id": "prop_release_1.1_task_failed",
  "status": "approved",
  "decision": "approved",
  "decision_id": "release_1.1_task_failed_pattern",
  "decided_by": "human:product-owner",
  "decided_at": "2026-05-01T00:00:00.000Z",
  "notes": "Approved. Reuses Release 1.0 task completion pattern. TaskFailed event follows same constraints (synchronous, idempotent subscribers). No new architectural decisions needed. Implementation straightforward."
}
EOF
```

**Notice:** Approval is faster because the pattern is already proven.

### Step 2.9: Accept Release 1.1 Memory

```bash
node cli/index.js memory accept "$V1_1_PROP" \
  --proposals examples/task-service/.cortex-v1.1/proposals \
  --memory examples/task-service/.cortex-v1.1/memory
```

---

## Phase 3: Release 1.2 - Adapt Pattern for Different Domain

### Step 3.1: New Feature in Release 1.2

**Feature:** "Task delegation: allow delegation of a task to another user. Emit TaskDelegated event."

**Twist:** Delegation has different constraints:
- Task can be delegated multiple times
- Event should be async (no blocking)
- Different subscriber model (only team notified, not external systems)

### Step 3.2: Analyze Release 1.2 Repo

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex-v1.2 \
  --no-install \
  --skip-repomix
```

### Step 3.3: Load Memory From 1.0 & 1.1

```bash
# Merge memories from both previous releases
cat examples/task-service/.cortex-v1.0/memory/accepted-memory.jsonl \
    examples/task-service/.cortex-v1.1/memory/accepted-memory.jsonl \
    > examples/task-service/.cortex-v1.2/memory/accepted-memory.jsonl
```

### Step 3.4: Build Context With Full Memory History

```bash
node cli/index.js context "Implement task delegation: reuse event pattern but make async" \
  --graph examples/task-service/.cortex-v1.2/graph \
  --capability examples/task-service/.cortex/capabilities/planner-full.json \
  --memory examples/task-service/.cortex-v1.2/memory \
  --out examples/task-service/.cortex-v1.2/context/task-delegation-with-memory.json
```

### Step 3.5: Evidence Shows Pattern Reuse AND Adaptation

```bash
V1_2_PROP='prop_release_1.2_task_delegated'

cat > "examples/task-service/.cortex-v1.2/proposals/$V1_2_PROP/evidence.json" <<'EOF'
{
  "target": "typescript:src/domain/task-service.ts:delegateTask",
  "applicablePreviousPatterns": [
    {
      "name": "Synchronous event emission",
      "source": "Release 1.0, Release 1.1",
      "applicability": "PARTIAL - reuse event structure, not sync behavior"
    }
  ],
  "adoptedAspects": [
    "Event structure (eventId, timestamp, taskId, metadata)",
    "Event publishing abstraction (eventPublisher.emit)",
    "Subscriber pattern for notification"
  ],
  "adaptedAspects": [
    "Async emission via queue (not sync, doesn't block delegation)",
    "Internal-only subscribers (not external systems)",
    "Different retry policy (can be retried; delegation is idempotent)"
  ],
  "riskLevel": "medium",
  "reasoning": "Familiar event pattern with known constraints, but async changes threading model. Require specific async test coverage."
}
EOF
```

### Step 3.6: Proposal Documents Intentional Variation

```bash
cat > "examples/task-service/.cortex-v1.2/proposals/$V1_2_PROP/adaptation-notes.md" <<'EOF'
# TaskDelegated Event: Intentional Variation from TaskCompleted Pattern

## What We Reuse From Release 1.0/1.1
- Event structure and metadata
- Event publisher abstraction
- Subscriber notification mechanism
- Event ID, timestamp, task context

## What We Change (And Why)

### 1. Sync → Async Emission
- **Previous:** TaskCompleted emitted synchronously (blocks if error)
- **New:** TaskDelegated emitted asynchronously (doesn't block delegation)
- **Reason:** Delegation should complete immediately even if queue is slow

### 2. External → Internal Subscribers
- **Previous:** External systems subscribe to completion (REST webhooks)
- **New:** Only internal team notification (email, UI update)
- **Reason:** Delegation is internal; no external integration needed

### 3. Non-Idempotent → Idempotent
- **Previous:** Subscribers handle blocking calls (must be idempotent)
- **New:** Subscribers are idempotent and can be retried
- **Reason:** Async queue provides retry semantics

## Verification
```bash
npm test -- --grep "TaskDelegated"
# Tests must verify:
# - delegateTask returns immediately (doesn't wait for event)
# - event is eventually emitted (async)
# - retries work correctly
# - internal subscribers may be called multiple times
```

## Decision Gate
**Question:** Is this variation intentional or a "bad reuse"?
**Answer:** Intentional. We're applying the event pattern to a different context with different constraints. Document and approve both the reuse AND the variations.

EOF
```

### Step 3.7: Approve With Explicit Variations

```bash
cat > "examples/task-service/.cortex-v1.2/proposals/$V1_2_PROP/approval.json" <<'EOF'
{
  "proposal_id": "prop_release_1.2_task_delegated",
  "status": "approved",
  "decision": "approved",
  "decision_id": "release_1.2_task_delegation_pattern",
  "decided_by": "human:product-owner",
  "decided_at": "2026-06-01T00:00:00.000Z",
  "notes": "Approved. Reuses event pattern from 1.0/1.1 but with intentional variations: async emission (no blocking), internal subscribers only, idempotent constraint. Document variations explicitly to prevent cargo-cult pattern reuse in future.",
  "variations": [
    "Async emission (queue-based, not sync)",
    "Internal subscribers only",
    "Idempotent with retry semantics"
  ]
}
EOF
```

### Step 3.8: Accept Release 1.2 Memory With Variation Notes

```bash
cat > "examples/task-service/.cortex-v1.2/proposals/$V1_2_PROP/memory-update.proposed.json" <<'EOF'
{
  "id": "mem_event_pattern_variations",
  "type": "pattern_variation",
  "scope": ["src/domain/**"],
  "base_pattern": "mem_task_completion_event_pattern",
  "claim": "Event emission can be sync (blocking) for completion or async (queued) for delegation depending on domain semantics",
  "variations": {
    "TaskCompleted": {
      "mode": "synchronous",
      "when": "Release 1.0",
      "subscribers": "external systems",
      "constraints": ["idempotent", "no blocking", "fails fast"]
    },
    "TaskFailed": {
      "mode": "synchronous",
      "when": "Release 1.1",
      "subscribers": "external systems",
      "constraints": ["idempotent", "no blocking", "same as completed"]
    },
    "TaskDelegated": {
      "mode": "asynchronous",
      "when": "Release 1.2",
      "subscribers": "internal team",
      "constraints": ["idempotent", "can retry", "eventual consistency ok"]
    }
  },
  "guidance": "Choose sync/async based on: (1) who needs to know (external vs internal), (2) timing constraints (must-block vs eventual), (3) failure semantics (fail-fast vs graceful retry)",
  "source_proposals": ["prop_release_1.0_task_completed", "prop_release_1.1_task_failed", "prop_release_1.2_task_delegated"]
}
EOF

node cli/index.js memory accept "$V1_2_PROP" \
  --proposals examples/task-service/.cortex-v1.2/proposals \
  --memory examples/task-service/.cortex-v1.2/memory
```

---

## Phase 4: Timeline View of Memory Evolution

### Step 4.1: Combined Memory Timeline

```bash
cat > examples/task-service/.cortex-v1.2/memory/EVOLUTION-TIMELINE.md <<'EOF'
# Memory Evolution Timeline

## Release 1.0 (2026-04-01)
### New Decisions
- ✅ **TaskCompleted Event Pattern** (synchronous, external subscribers)
  - Files: task-events.ts, task-service.ts
  - Constraints: idempotent, blocking, fail-fast

## Release 1.1 (2026-05-01)
### Reused Patterns
- ✅ **TaskFailed Event Pattern** (reuse 1.0 pattern exactly)
  - Same as TaskCompleted
  - Faster approval (pattern proven)

### Lessons Learned
- Pattern works well for synchronous required-to-succeed events
- External system integration stable
- Subscribers handle backpressure correctly

## Release 1.2 (2026-06-01)
### Adapted Patterns
- ✅ **TaskDelegated Event Pattern** (variation: async, internal subscribers)
  - Base: 1.0/1.1 pattern
  - Variation: async queue, eventual consistency
  - New use case: internal notification, non-blocking

### Lessons Learned
- Can vary pattern for different contexts
- Async requires different subscriber guarantees
- Internal vs external subscribers have different requirements
- Document intentional variations to prevent cargo-cult reuse

## Pattern Evolution Summary

| Release | Event | Mode | Subscribers | Constraint | Approval Notes |
|---------|-------|------|-------------|-----------|-----------------|
| 1.0 | TaskCompleted | Sync | External | Idempotent | New pattern; full review |
| 1.1 | TaskFailed | Sync | External | Idempotent | Pattern reuse; faster |
| 1.2 | TaskDelegated | Async | Internal | Idempotent+Retry | Intentional variation; documented |

## Key Insights

1. **Reuse Speeds Development:** 1.1 approved faster because pattern was proven.
2. **Variations Prevent Premature Generalization:** 1.2 shows pattern is context-dependent.
3. **Memory Compounds:** Later releases benefit from earlier decisions.
4. **Document Variations:** When deviating from pattern, document intentional changes.

EOF

cat examples/task-service/.cortex-v1.2/memory/EVOLUTION-TIMELINE.md
```

---

## Phase 5: Future Release Leverages Evolved Memory

### Step 5.1: Release 1.3 Starts With Full Memory

**Scenario:** "Implement TaskAssigned event for task assignment."

```bash
node cli/index.js context "Implement task assigned event" \
  --graph examples/task-service/.cortex-v1.3/graph \
  --capability examples/task-service/.cortex/capabilities/planner-full.json \
  --memory examples/task-service/.cortex-v1.2/memory \
  --out examples/task-service/.cortex-v1.3/context/task-assigned-with-history.json
```

### Step 5.2: Developer Sees Full Pattern History

Context now includes memory showing:

```json
{
  "memoryIncluded": [
    {
      "release": "1.0",
      "pattern": "Sync event for external systems",
      "example": "TaskCompleted"
    },
    {
      "release": "1.1",
      "pattern": "Reuse sync pattern",
      "example": "TaskFailed"
    },
    {
      "release": "1.2",
      "pattern": "Async event variation",
      "example": "TaskDelegated",
      "guidance": "Consider constraints: internal vs external, blocking vs async"
    }
  ],
  "suggestedApproach": "TaskAssigned similar to TaskDelegated (internal, async) - reuse 1.2 pattern"
}
```

### Step 5.3: Memory-Informed Decision

Developer proposes:

```
"Implement TaskAssigned event using TaskDelegated pattern (async, internal subscribers)"
```

Approval is instant because:
- Pattern is proven (three releases of data)
- Constraints are documented
- Variations are understood

---

## Key Metrics: Memory Growth Over Time

```bash
cat > examples/task-service/.cortex-v1.2/memory/METRICS.md <<'EOF'
# Memory Metrics Over Three Releases

## Proposal & Approval Metrics
| Release | Proposals | Approved | Avg Approval Time | New Patterns | Reused |
|---------|-----------|----------|-------------------|--------------|--------|
| 1.0 | 3 | 3 | 2 days | 3 | - |
| 1.1 | 2 | 2 | 0.5 days | 0 | 2 |
| 1.2 | 1 | 1 | 1 day | 0 | 1 (with variation) |

## Observation
- Release 1.0: New patterns, full review required
- Release 1.1: Reused pattern reduces approval time 4x
- Release 1.2: Adapted pattern, still faster than 1.0 but more review than 1.1

## Memory Size
- Release 1.0: 1 approved pattern = 500 tokens
- Release 1.1: 2 approved patterns = 900 tokens (cumulative)
- Release 1.2: 3 patterns + variations = 1,200 tokens
- Growth: Logarithmic, manageable

## Developer Efficiency
- Release 1.0: "What should the pattern be?" (design-heavy)
- Release 1.1: "Should we follow Release 1.0 pattern?" (verification-heavy)
- Release 1.2: "Which pattern variant applies?" (selection-heavy)

EOF
```

---

## Key Insights: Memory Compounding Over Time

| Phase | Role | Memory | Benefit |
|-------|------|--------|---------|
| **Design** (Release 1.0) | Architect | New approved decisions | Establish patterns |
| **Replication** (Release 1.1) | Developer | Reuse proven patterns | Faster approval, consistent implementation |
| **Variation** (Release 1.2) | Architect/Developer | Adapt to context | Prevent cargo-cult; understand when to vary |
| **Selection** (Release 1.3+) | Developer | Consult memory history | Choose right pattern with confidence |

---

## Anti-Patterns in Memory Evolution

❌ Copy patterns blindly across releases
✅ Explicitly evaluate applicability; document reuse or variations

❌ Create new pattern when similar one exists
✅ Query memory; evaluate fitness; document decision

❌ Forget to document why pattern was chosen
✅ Record in memory: rationale, constraints, when to apply

❌ Memory grows unbounded
✅ Regular reviews; archive obsolete patterns; version memory

---

## Memory Best Practices

1. **Capture Decisions, Not Just Code:** Memory should answer "why" not just "what"
2. **Version Patterns:** Link patterns to releases that created them
3. **Document Variations:** Explain intentional deviations from established patterns
4. **Review Regularly:** Quarterly memory audit; retire invalid patterns
5. **Timeline Views:** See how decisions evolved; understand tradeoffs
6. **Guidance, Not Rules:** Memory suggests; developer decides with human approval

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
