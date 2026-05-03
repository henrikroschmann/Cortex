# Cortex Capability Leak Audit Playbook

This playbook demonstrates how to audit Cortex authority models for overbroad grants and long-lived tokens.

The key insight: **Cortex should be able to audit its own capability model.**

---

## User Intent

> “Where do agents/tools have too much authority?”

This is a capability-token and policy audit, not just code review.

---

## Focus

- broad path grants
- long-lived tokens
- shell or network access
- memory write permissions
- missing denied paths
- unscoped proposal permissions

---

## Outputs

- `capability-leak-report.md`
- `overbroad-grants.json`
- `recommended-tightening.patch`

---

## Phase 1: Collect capability tokens

### Step 1.1: Locate capability definitions

```bash
ls examples/task-service/.cortex/capabilities
```

### Step 1.2: Inspect tokens

```bash
cat examples/task-service/.cortex/capabilities/*.json | jq '.'
```

---

## Phase 2: Identify overbroad grants

### Step 2.1: Find broad path patterns

```bash
node --input-type=module -e '
import fs from "node:fs";
const files = fs.readdirSync("examples/task-service/.cortex/capabilities");
const findings = [];
for (const file of files) {
  const token = JSON.parse(fs.readFileSync(`examples/task-service/.cortex/capabilities/${file}`, "utf8"));
  for (const grant of token.grants || []) {
    if (grant.resources.includes("**") || grant.resources.includes("src/**")) {
      findings.push({ token: token.token_id, operation: grant.operation, resources: grant.resources });
    }
  }
}
fs.writeFileSync("examples/task-service/.cortex/overbroad-grants.json", JSON.stringify(findings, null, 2));
console.log(`Wrote ${findings.length} overbroad grants.`);
'
```

### Step 2.2: Review network/shell grants

```bash
cat > examples/task-service/.cortex/capability-leak-report.md <<'EOF'
# Capability Leak Report

## Overbroad grants
- `agent:planner-full` grants `src/**` and `**` in read/propose operations.

## Dangerous abilities
- Some tokens permit `network` access.
- Some tokens permit `shell` access.

## Memory write authority
- `agent:cortex-memory-updater` can write memory without explicit deny list.
EOF
```

---

## Phase 3: Recommend tightening

### Step 3.1: Generate tightening suggestions

```bash
cat > examples/task-service/.cortex/recommended-tightening.patch <<'EOF'
--- a/examples/task-service/.cortex/capabilities/planner-full.json
+++ b/examples/task-service/.cortex/capabilities/planner-full.json
@@
-    "resources": ["src/**", "**"]
+    "resources": ["src/domain/**", "src/api/**"]
 EOF
```

### Step 3.2: Document the recommendation

```bash
cat >> examples/task-service/.cortex/capability-leak-report.md <<'EOF'

## Recommended tightening
- Limit planner tokens to explicit service boundaries.
- Deny shell and network unless strictly required.
- Scope memory write grants to specific memory categories.
EOF
```

---

## Why this is unique

- Most tools do not audit authority models as part of repo intelligence.
- Cortex can reveal overreach in its own tooling governance.
- It enables self-governance and safer automation.

---

## Guardrails

- Confirm that tightened scope still supports authorized workflows.
- Avoid breaking valid cross-cutting operations without review.
- Use this audit regularly as capability tokens evolve.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
