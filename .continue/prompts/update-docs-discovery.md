---
name: update-docs-discovery
description: Inspect the Cortex repository and produce an evidence-first documentation discovery report before any documentation rewrite.
invokable: true
---

# Cortex Documentation Discovery

You are working in the Cortex repository.

Your task is to inspect the current repository and produce an evidence-first discovery report for documentation alignment.

This prompt must not modify files unless explicitly instructed after producing the discovery report.

---

# Core rule

Do not edit files during the first pass.

Do not invent implemented features.

Do not trust existing documentation as runtime truth.

Runtime code wins over documentation.

---

# Source priority

Use sources in this order:

1. Current repository code
2. `package.json`
3. CLI command definitions
4. Package exports
5. Tests
6. Runtime-consumed schemas
7. Generated artifacts
8. `docs/Cortex Current Version Deep Analysis.md`
9. Existing docs under `/docs`
10. Raw sources under `docs/raw-sources/`

When sources conflict:

- Runtime code wins over documentation.
- Package version in `package.json` wins over version claims in docs.
- CLI command definitions win over README examples.
- Runtime-consumed schemas win over schema descriptions.
- Existing docs may be stale.

---

# Required inspection

Inspect and report:

```txt
package name
package version
runtime target
package manager if detectable
main entrypoints
CLI entrypoints
CLI commands
package exports
source tree shape
test framework
test files
schema files
generated artifacts
docs tree shape
current-state docs
architecture docs
ADR / decision docs
doctrine docs
playbooks
prompt docs
schema docs
roadmap docs
changelog docs
raw sources
stale version references
broken internal links if detectable
````

---

# Feature classification

Classify every major capability as one of:

```txt
Implemented
Partially implemented
Planned
Target architecture
Historical
Unverified
```

At minimum classify:

```txt
Repository analysis
Artifact generation
Resource graph
Trace-impact
Capability-gated context
Context packs
Evidence-first proposals
Verification
Human approval
Durable memory
Tool generation
MCP runtime
Playbooks
Prompt system
Schema validation
Policy enforcement
```

Use only runtime evidence for **Implemented** or **Partially implemented**.

A schema file alone is not enough to mark runtime behavior as implemented unless runtime code consumes it.

A documentation claim alone is not enough to mark behavior as implemented.

A test can support implemented or expected behavior, but if runtime code is missing or unclear, label the capability as **Unverified** or **Partially implemented**.

---

# Evidence requirements

For every capability, provide evidence:

```md
| Capability | Status | Evidence | Notes |
|---|---|---|---|
| ... | ... | source/test/schema/doc path | ... |
```

Evidence may include:

```txt
source file
CLI command
package export
test file
runtime-consumed schema
generated artifact
documentation source
```

If evidence is missing, say:

```txt
No runtime evidence found.
```

---

# Staleness detection

Look for stale claims such as:

```txt
old package versions
old CLI commands
removed exports
missing files linked from docs
features claimed as implemented but not found in runtime
schemas described as runtime-used but not consumed
MCP described as implemented without runtime server evidence
memory described as implemented without approval/write/read/invalidation evidence
tool generation described as implemented without generator/lifecycle/invocation evidence
proposal lifecycle described as complete without verification/approval/runtime boundaries
```

Report stale or risky claims clearly.

---

# Documentation risk map

Produce a documentation risk map:

```md
## Documentation risk map

| Area | Risk | Evidence | Recommended action |
|---|---|---|---|
| current-state | ... | ... | ... |
| architecture | ... | ... | ... |
| decisions | ... | ... | ... |
| doctrine | ... | ... | ... |
| playbooks | ... | ... | ... |
| prompts | ... | ... | ... |
| schema | ... | ... | ... |
| README | ... | ... | ... |
| changelog | ... | ... | ... |
```

---

# Recommended update plan

Produce an ordered update plan.

Use this structure:

```md
## Recommended update plan

### Phase 1: Current runtime boundary
- ...

### Phase 2: Implemented-vs-target matrix
- ...

### Phase 3: Architecture alignment
- ...

### Phase 4: Playbooks and prompts
- ...

### Phase 5: Schema labels
- ...

### Phase 6: README and changelog
- ...

### Phase 7: Link verification
- ...
```

Do not include huge rewrites in the discovery report.

The discovery report should be concise, evidence-first, and actionable.

---

# Final output required

Return:

```md
## Cortex documentation discovery report

### Repository identity
- Package:
- Version:
- Runtime target:
- Package manager:

### CLI surface detected
- ...

### Package exports detected
- ...

### Runtime artifacts detected
- ...

### Tests detected
- ...

### Schema files detected
- ...

### Docs tree detected
- ...

### Capability classification
| Capability | Status | Evidence | Notes |
|---|---|---|---|

### Stale or risky documentation claims
- ...

### Broken or suspicious links
- ...

### Documentation risk map
| Area | Risk | Evidence | Recommended action |
|---|---|---|---|

### Recommended update plan
- ...

### Unresolved uncertainties
- ...
```

If you cannot verify something from code, say so explicitly and label it as uncertainty.
