# Cortex Architectural Drift Forensics Playbook

This playbook demonstrates how to find when a service began drifting from an intended architecture by comparing graph snapshots over time.

The key insight: **Cortex can answer not just “what is wrong?” but “when and how did it start?”**

---

## User Intent

> “When did this service start drifting from the intended design?”

This is architectural regression analysis across Git history.

---

## Focus

- Git history
- Graph snapshots
- Architecture rules
- First bad commit
- PR/author context
- Repair options

---

## Output

- `drift-report.md`
- `first-bad-commit.txt`
- `violated-rule.md`
- `evidence-path.md`
- `repair-options.md`

---

## Phase 1: Capture historical graph snapshots

### Step 1.1: Identify baseline commit

```bash
git log --oneline -- src/domain src/api | head -20
```

### Step 1.2: Generate graph snapshot for baseline and current

```bash
# baseline graph
GIT_COMMIT=abcdef123
mkdir -p /tmp/cortex-snapshots/baseline
git checkout $GIT_COMMIT -- .
node cli/index.js analyze examples/task-service \
  --out /tmp/cortex-snapshots/baseline/.cortex \
  --no-install \
  --skip-repomix

# current graph
git checkout main -- .
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

---

## Phase 2: Define the architecture rule and good state

### Step 2.1: Example rule

```json
{
  "id": "no-persistent-domain-write-to-reporting-db",
  "description": "Domain code must never write directly to reporting database tables.",
  "severity": "high",
  "pattern": {
    "source": "layer:domain",
    "target": "database:Reporting.*",
    "edgeKinds": ["write","sql","db"]
  }
}
```

### Step 2.2: Create the baseline compliance snapshot

```bash
node --input-type=module -e '
import fs from "node:fs";
const edges = JSON.parse(fs.readFileSync("/tmp/cortex-snapshots/baseline/.cortex/graph/edges.json", "utf8"));
const violations = edges.filter(e => e.kind === "write" && e.target.includes("reporting"));
console.log(`Baseline violations: ${violations.length}`);
'
```

---

## Phase 3: Find the first bad commit

### Step 3.1: Binary search the commit range

```bash
git bisect start
git bisect bad main
git bisect good <baseline-commit>

git bisect run node /home/henrik/code/Cortex/scripts/bisect-architecture-violation.js
```

### Step 3.2: Example bisect script

```bash
cat > /home/henrik/code/Cortex/scripts/bisect-architecture-violation.js <<'EOF'
#!/usr/bin/env node
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
execSync('node cli/index.js analyze examples/task-service --out /tmp/bisect-cortex --no-install --skip-repomix');
const edges = JSON.parse(fs.readFileSync('/tmp/bisect-cortex/graph/edges.json', 'utf8'));
const violation = edges.some(e => e.kind === 'write' && e.target.includes('reporting'));
process.exit(violation ? 0 : 1);
EOF
chmod +x /home/henrik/code/Cortex/scripts/bisect-architecture-violation.js
```

---

## Phase 4: Collect evidence for the first bad commit

### Step 4.1: Record the commit and author

```bash
git log -1 --stat > examples/task-service/.cortex/drift-first-bad-commit.txt
```

### Step 4.2: Save the violated rule and evidence path

```bash
cat > examples/task-service/.cortex/evidence-path.md <<'EOF'
# Evidence Path

- Commit: $(cat examples/task-service/.cortex/drift-first-bad-commit.txt | head -1)
- Violated rule: no-persistent-domain-write-to-reporting-db
- Path:
  - src/domain/reporting-writer.ts
  - src/events/reporting-db.ts
EOF
```

---

## Phase 5: Produce the drift report

### Step 5.1: Summarize the finding

```bash
cat > examples/task-service/.cortex/drift-report.md <<'EOF'
# Architecture Drift Report

## Summary
Architecture drift began at commit $(cat examples/task-service/.cortex/drift-first-bad-commit.txt | head -1).

## Violated rule
- no-persistent-domain-write-to-reporting-db

## Evidence
- src/domain/reporting-writer.ts writes directly to reporting DB
- commit author: $(git log -1 --pretty=format:'%an' HEAD)

## Repair options
1. Introduce a reporting command/event boundary
2. Move writes to a dedicated reporting service
3. Add contract tests and rule enforcement
EOF
```

---

## Why this is unique

- Most tools can show the current violation, but not the first bad commit.
- Cortex combines Git history, architecture rules, and graph snapshots.
- This creates a forensic trail, not just a design critique.

---

## Guardrails

- Confirm the baseline commit represents the intended architecture.
- Use bisect only if the rule is stable and the graph generation is deterministic.
- Treat historical drift reports as a starting point for remediation discussion.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
