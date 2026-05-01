# Documentation Honesty Rules

These rules apply to Cortex documentation, README files, ADRs, architecture docs, current-state docs, schema docs, playbooks, prompts, changelogs, and generated documentation.

## Core principle

Documentation must describe what is true, not what we hope is true.

Do not inflate implementation status.

Do not convert roadmap language into runtime claims.

Do not claim that Cortex implements a feature unless current runtime evidence proves it.

---

# Source of truth

Use this source priority when documentation sources conflict:

1. Current repository code
2. `package.json`
3. CLI command definitions
4. Package exports
5. Tests
6. Runtime-consumed schemas
7. Generated artifacts
8. Current-state documentation
9. Architecture documentation
10. ADRs / decisions
11. Roadmap
12. Research notes
13. Raw sources
14. Old documentation

Runtime code wins over documentation.

`package.json` wins over stale version claims.

CLI command definitions win over README examples.

Runtime-consumed schemas win over schema docs.

Existing docs may be stale.

---

# Required status labels

Use explicit labels:

```txt
Implemented
Partially implemented
Planned
Target architecture
Historical
Draft
Unverified
````

Use **Implemented** only when runtime evidence proves the capability exists.

Use **Partially implemented** when some runtime support exists, but the full described capability is incomplete.

Use **Planned** for intended near-term work that is not implemented.

Use **Target architecture** for strategic design direction.

Use **Historical** for old context, old decisions, old versions, or preserved provenance.

Use **Draft** for incomplete proposals or schemas not yet approved.

Use **Unverified** when the documentation claim may be true but cannot be confirmed from available evidence.

---

# What counts as evidence

Valid evidence includes:

* source file
* CLI command definition
* package export
* runtime-consumed schema
* generated artifact
* test file
* graph output
* trace-impact output
* configuration file
* package script
* migration file
* build script

Documentation alone is not implementation evidence.

A schema file alone is not implementation evidence unless runtime code consumes or validates it.

A test alone may prove expected behavior, but if runtime implementation is missing or unclear, classify the capability as **Partially implemented** or **Unverified**.

A generated artifact proves generation only if its producer is found in runtime code or tooling.

---

# Implementation claim rules

Avoid vague implementation claims such as:

```txt
Cortex supports X.
Cortex provides Y.
Cortex enforces Z.
Cortex guarantees A.
```

Prefer evidence-bound statements:

```txt
Cortex currently generates <artifact> through <command/source>.
```

```txt
Cortex exposes <command> from <CLI source file>.
```

```txt
The repository contains target documentation for <capability>, but no verified runtime implementation was found.
```

```txt
The schema exists, but no runtime consumer was found during this pass.
```

```txt
The behavior is partially implemented: <implemented part> exists, while <missing part> is still target architecture.
```

---

# Current vs target separation

Every document that mixes present and future behavior must clearly separate:

```txt
Current runtime
Partially implemented behavior
Target architecture
Known gaps
Unverified claims
```

Do not blur these categories.

Do not say “Cortex is” when the accurate phrase is “Cortex aims to be.”

Do not say “Cortex enforces” when the accurate phrase is “Cortex documents an intended enforcement model.”

Do not say “Cortex stores memory” when the accurate phrase is “Cortex has target architecture for human-approved durable memory.”

---

# Version honesty

Current version claims must match `package.json`.

Historical changelog entries may keep old version numbers.

Historical ADRs may keep old version references if clearly historical.

Current-state docs and README files must not claim stale versions as current.

If multiple runtime-boundary documents exist, the current one must be clearly identifiable.

If unsure which version is current, read `package.json` and label uncertainty.

---

# Schema honesty

Schema docs must label schemas as one of:

```txt
Runtime-used
Target-only
Draft
Historical
Unverified
```

Do not mark a schema as **Runtime-used** unless runtime code consumes, validates, generates, or depends on it.

If a schema exists only in docs, label it **Target-only**, **Draft**, or **Unverified**.

Do not rename runtime-consumed schemas without updating code and tests.

Do not claim schema validation exists unless runtime code proves it.

---

# Capability honesty

Do not claim these are complete unless runtime evidence proves them:

* MCP runtime
* production-grade capability enforcement
* capability-gated context
* authorization audit log
* evidence-first proposal lifecycle
* complete verification lifecycle
* human approval workflow
* durable memory
* generated tool lifecycle
* autonomous execution
* policy enforcement
* context pack lifecycle
* tool invocation safety
* graph semantic understanding

If only part of a capability exists, name the implemented part precisely.

Example:

```txt
Implemented: context pack generation.
Partially implemented: capability-gated context retrieval.
Planned: production-grade enforcement and audit.
```

---

# Architecture honesty

Architecture docs may describe target architecture, but must not present it as implemented.

For each major architecture stage, state status:

```txt
repository analyzer
artifact generator
resource graph
trace-impact
capability-gated context
evidence-first proposals
verification
human approval
memory
tool generation
```

For each stage, include:

* status
* runtime evidence
* current behavior
* target behavior
* known gaps

Do not call the entire architecture implemented because one early stage exists.

---

# Playbook honesty

Playbooks may describe ideal workflows.

But every playbook must state:

* required capabilities
* current implementation status
* evidence available
* assumptions
* guardrails
* unresolved uncertainties

Do not imply a playbook is fully executable unless runtime tooling supports all required capabilities.

A playbook depending on target-only capabilities must be labeled **Planned** or **Target architecture**.

---

# Prompt honesty

Prompt docs must not imply that prompts can access unavailable tools, denied context, or unimplemented capabilities.

Prompts must require:

* explicit evidence
* labeled assumptions
* missing-context reporting
* no bypassing capability checks
* no raw chain-of-thought storage
* facts separated from inference

Do not document prompt behavior as guaranteed unless tooling enforces it.

---

# ADR and decision honesty

Every ADR should have a status:

```txt
Proposed
Accepted
Partially Implemented
Implemented
Superseded
Historical
Unverified
```

Do not mark an ADR as implemented unless runtime code proves it.

If a decision is accepted but not implemented, mark it **Accepted** or **Partially Implemented**, not **Implemented**.

If an ADR is obsolete, mark it **Superseded** and link to the replacement if known.

---

# Changelog honesty

Changelog entries should preserve history.

Do not rewrite historical entries to match current architecture.

If a changelog entry is wrong or misleading, add a correction note rather than silently changing history.

A new changelog entry for documentation alignment should include:

* version alignment
* current-state refresh
* architecture/runtime boundary clarification
* playbook updates
* prompt updates
* schema label updates
* link fixes
* unresolved uncertainties

---

# Link honesty

Do not link to files that do not exist.

Do not create empty placeholder files just to satisfy links unless explicitly requested.

If the intended target is unclear, report the broken link instead of guessing.

If a file is historical, link to it as historical.

If a raw source is provenance, do not rewrite it as canonical documentation.

---

# Language rules

Prefer precise language.

Use:

```txt
currently
verified
partially implemented
target
planned
unverified
no runtime evidence found
```

Avoid:

```txt
fully supports
guarantees
complete
production-grade
autonomous
intelligent
self-improving
enforces
always
never
```

unless runtime evidence justifies the term.

Avoid hype.

Avoid marketing language in current-state docs.

Use product framing carefully:

```txt
Cortex is a repository intelligence generator evolving into a capability-oriented control plane for human-approved AI-assisted software engineering.
```

---

# Uncertainty handling

If evidence is missing, say so.

If runtime behavior is unclear, label it **Unverified**.

If a source appears stale, say it appears stale and explain why.

If two sources conflict, identify the conflict and state which source was treated as authoritative.

Do not resolve uncertainty by guessing.

---

# Final summary requirements

When updating documentation, include:

```md
### Documentation honesty checks
- Runtime claims verified:
- Claims downgraded from implemented:
- Target architecture labels added:
- Historical labels added:
- Unverified claims left unresolved:
- Stale version references fixed:
- Schema status labels corrected:
```

Never claim all documentation is accurate unless links, versions, and implementation claims were actually checked.

