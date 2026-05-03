# Cortex Test Gap From Impact Trace Playbook

This playbook demonstrates how to map a proposed code change to missing tests using the impact graph.

The key insight: **If the graph says a symbol is affected, the test surface should match it.**

---

## User Intent

> “If I change this symbol, what tests are missing?”

This is a test coverage gap analysis driven by impact tracing.

---

## Focus

- affected behavior
- existing tests
- missing tests
- recommended test cases
- test skeleton proposal

---

## Outputs

- `affected-behavior.md`
- `existing-tests.md`
- `missing-tests.md`
- `recommended-test-cases.md`

---

## Phase 1: Identify the changed symbol

### Step 1.1: Choose a target symbol

Example:

```bash
TARGET='typescript:src/domain/task-service.ts:completeTask'
```

### Step 1.2: Trace impact

```bash
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction both \
  --max-depth 4 \
  --out examples/task-service/.cortex/test-gap/impact.json
```

---

## Phase 2: Map tests to impacted symbols

### Step 2.1: Find test symbols

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
const testNodes = nodes.filter(n => n.kind === "test" || n.file.includes(".test.ts"));
fs.writeFileSync("examples/task-service/.cortex/test-gap/test-nodes.json", JSON.stringify(testNodes, null, 2));
console.log(`Found ${testNodes.length} test nodes.`);
'
```

### Step 2.2: Compare impacted symbols with tests

```bash
node --input-type=module -e '
import fs from "node:fs";
const impact = JSON.parse(fs.readFileSync("examples/task-service/.cortex/test-gap/impact.json", "utf8"));
const tests = JSON.parse(fs.readFileSync("examples/task-service/.cortex/test-gap/test-nodes.json", "utf8"));
const impacted = new Set(impact.indirectImpact || impact.impact || []);
const covered = tests.filter(t => impacted.has(t.id));
fs.writeFileSync("examples/task-service/.cortex/test-gap/existing-tests.json", JSON.stringify(covered, null, 2));
console.log(`Covered impacted symbols: ${covered.length}`);
'
```

---

## Phase 3: Identify missing tests

### Step 3.1: Create the gap analysis

```bash
cat > examples/task-service/.cortex/missing-tests.md <<'EOF'
# Missing Tests

- No direct unit test for `TaskService.completeTask` error propagation.
- No integration test covering `TaskCompleted` event delivery to AnalyticsService.
- No regression test for subscriber retry logic after failed event publish.
EOF
```

### Step 3.2: Define recommended test cases

```bash
cat > examples/task-service/.cortex/recommended-test-cases.md <<'EOF'
# Recommended Test Cases

1. `TaskService.completeTask` should propagate notification failures.
2. `TaskCompleted` should be published when task completes.
3. AnalyticsService should consume `TaskCompleted` and update the projection.
4. Subscriber retry logic should be idempotent and not duplicate side effects.
EOF
```

---

## Phase 4: Present the affected behavior

### Step 4.1: Document the behavior

```bash
cat > examples/task-service/.cortex/affected-behavior.md <<'EOF'
# Affected Behavior

- Task completion workflow
- Event publication and consumer processing
- Subscriber notification and projection updates
- Error handling for downstream failures
EOF
```

---

## Why this is unique

- Generic test tools can show coverage but not whether it matches impact.
- Cortex connects the change graph to the test graph and finds gaps.
- It provides a concrete test plan for the exact affected behavior.

---

## Guardrails

- Validate test gaps with developers; some code paths may be intentionally untested.
- Prioritize high-risk behavior and cross-service impact.
- Use the recommended tests as a starting point, not an exhaustive list.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
