# Cortex Architecture Decision Compliance Playbook

This playbook demonstrates how to validate code against an ADR or architectural decision using graph assertions and policy checks.

The key insight: **Architectural decisions should be executable and continuously verifiable.**

---

## User Intent

> “Are we still following ADR-004?”

This is ADR-to-code validation, not just documentation review.

---

## Focus

- Decision records
- Graph assertions
- Policy checks
- Unknown and unverified areas
- Suggested rule formalization

---

## Output

- `adr-compliance-report.md`
- `adr-violations.json`
- `adr-unknown-areas.md`
- `adr-suggested-rules.md`

---

## Phase 1: Translate ADR into rules

### Step 1.1: Example ADR statement

```text
Device updates must be async through command stream.
```

### Step 1.2: Define the executable rule

```json
{
  "id": "adr-004-device-async-command",
  "description": "Device update flows must go through the command stream, not direct HTTP orchestration.",
  "pattern": {
    "forbidden": ["http","sync_call"],
    "required": ["command_stream","publish","consume"]
  },
  "severity": "high"
}
```

---

## Phase 2: Evaluate the graph

### Step 2.1: Find direct HTTP orchestration

```bash
cat examples/task-service/.cortex/graph/edges.json | jq '[.[] | select(.kind == "http" or .kind == "sync_call")]'
```

### Step 2.2: Check for command stream use

```bash
cat examples/task-service/.cortex/graph/edges.json | jq '[.[] | select(.kind == "publish" or .kind == "consume" or .kind == "command_stream")]'
```

---

## Phase 3: Report compliance findings

### Step 3.1: Generate report

```bash
cat > examples/task-service/.cortex/adr-compliance-report.md <<'EOF'
# ADR Compliance Report

## ADR: ADR-004 Device updates must be async through command stream.

### Findings
- Direct HTTP orchestration found in `src/device/device-controller.ts`.
- Command stream publication found in `src/device/device-commands.ts`.

### Compliance status
- Status: Partial compliance
- Violations: 1
- Unknown areas: 2
EOF
```

### Step 3.2: Save violations

```bash
cat > examples/task-service/.cortex/adr-violations.json <<'EOF'
[
  {
    "rule": "adr-004-device-async-command",
    "evidence": ["src/device/device-controller.ts -> HttpService.post('/device/update')"]
  }
]
EOF
```

---

## Phase 4: Highlight unknown areas

### Step 4.1: Identify unverified paths

```bash
cat > examples/task-service/.cortex/adr-unknown-areas.md <<'EOF'
# ADR Unknown Areas

- `src/device/legacy-device-sync.ts`: unclear if this path uses command stream or sync HTTP.
- `src/device/retry-handler.ts`: unclear if retries are executed by the command stream.
EOF
```

---

## Phase 5: Suggest rules and formalization

### Step 5.1: Write suggested rules

```bash
cat > examples/task-service/.cortex/adr-suggested-rules.md <<'EOF'
# Suggested Rule Formalization

## Rule: Device update must be async
- Forbid direct HTTP or RPC calls from domain code to device update endpoints.
- Require all updates to be expressed as command events on the command stream.
- Require at least one consumer with explicit retry/idempotency handling.
EOF
```

---

## Why this is unique

- Most ADRs rot because they are not executable. Cortex makes them checkable.
- It links the decision to actual code paths and violations.
- It identifies unknown areas where code cannot be validated automatically.

---

## Guardrails

- Confirm the ADR translation with architecture owners.
- Treat unknown areas as a priority for additional instrumentation or review.
- Keep the decision executable and maintain the rule set over time.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
