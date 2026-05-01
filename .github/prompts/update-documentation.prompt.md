---
name: update-documentation
description: Use this prompt when the Cortex documentation needs to be synchronized with the current runtime, package version, CLI surface, schemas, roadmap, playbooks, and target architecture.
---

# Update Cortex Documentation

You are working in the Cortex repository.

Your task is to update and align **all documentation under `/docs`** so it accurately reflects the current implementation, current package version, and target architecture.

Do not invent implemented features. Clearly separate:

- **Implemented**
- **Partially implemented**
- **Planned / target architecture**

## Repository context

The documentation tree may include:

```txt
docs/
  architecture/
  changelog/
  current-state/
  decisions/
  doctrine/
  playbooks/
  prompts/
  raw-sources/
  research/
  roadmap/
  schema/
  Cortex Current Version Deep Analysis.md
  README.md
````

Primary sources of truth, in priority order:

1. Current repository code
2. `package.json`
3. CLI command definitions
4. Tests
5. `docs/Cortex Current Version Deep Analysis.md`
6. Existing docs under `/docs`
7. Raw sources under `/docs/raw-sources`

When sources conflict, **runtime code wins** over documentation.

---

# Required workflow

## 1. Inspect current runtime

Before editing documentation, inspect:

* `package.json`
* CLI entrypoints
* exported package APIs
* available commands
* test files
* schema files
* `docs/Cortex Current Version Deep Analysis.md`
* existing `/docs` tree

Determine:

```txt
package name
package version
runtime target
CLI commands
package exports
implemented features
partially implemented features
planned features
known gaps
test coverage
```

---

# Documentation update goals

## 2. Version alignment

Update stale version references.

Rules:

* Replace obsolete current-version claims such as `v0.0.3` or `v0.0.6` if the package version has moved on.
* Historical changelog entries may keep old versions.
* Historical docs must clearly say they are historical.
* Add or update a current runtime boundary document for the current package version.

Create or update:

```txt
docs/current-state/runtime-boundary-<version>.md
docs/current-state/implemented-vs-target.md
```

The runtime boundary must explicitly state what Cortex is today and what remains target architecture.

---

## 3. Current-state documentation

Update `docs/current-state/`.

It should include:

* current package version
* current CLI commands
* current package exports
* current generated artifacts
* current graph capabilities
* current context/proposal capabilities
* current test status if known
* implemented vs partial vs planned matrix
* known gaps
* recommended next steps

Do not claim the following are complete unless verified in code:

* MCP runtime
* human-approved durable memory
* generated tool lifecycle
* full proposal lifecycle
* autonomous execution
* production-grade capability enforcement

---

## 4. Architecture documentation

Update `docs/architecture/`.

The architecture should describe Cortex as a staged system:

```txt
repository analyzer
  -> artifact generator
  -> resource graph
  -> trace-impact
  -> capability-gated context
  -> evidence-first proposals
  -> verification
  -> human approval
  -> memory
  -> tool generation
```

For each architecture document, state whether the described capability is:

```txt
Implemented
Partially implemented
Planned
```

Architecture docs to update or create as needed:

```txt
docs/architecture/system-overview.md
docs/architecture/capability-model.md
docs/architecture/context-engine.md
docs/architecture/evidence-model.md
docs/architecture/enforcement-points.md
docs/architecture/graph-evolution.md
docs/architecture/memory-model.md
docs/architecture/tool-generation.md
```

Important:

* Map capability concepts to actual runtime artifacts where possible.
* Keep graph and trace-impact as the current foundation.
* Do not overstate policy enforcement.
* Do not treat schemas as implemented runtime unless code actually validates or consumes them.

---

## 5. ADR / decisions cleanup

Review all files under:

```txt
docs/decisions/
```

Ensure every ADR has a clear status:

```txt
Proposed
Accepted
Partially Implemented
Implemented
Superseded
```

Update ADRs for:

* capability-oriented control plane
* human-approved memory
* evidence-first proposals
* spec-first tool generation

If capability-gated context exists in runtime, mark that portion as **Partially Implemented**.

If proposal skeletons exist in runtime, mark evidence-first proposals as **Partially Implemented**.

Do not mark durable memory or tool-generation lifecycle as implemented unless runtime proves it.

---

## 6. Doctrine cleanup

Update `docs/doctrine/`.

Doctrine should be stable and timeless.

Keep principles such as:

```txt
No capability = no context.
No context = no reasoning.
No verification = no trust.
No human approval = no memory.
```

Doctrine should avoid:

* exact model names
* hardware prices
* current vendor claims
* temporary implementation details
* roadmap-specific claims

Preferred product framing:

```txt
Cortex is a repository intelligence generator evolving into a capability-oriented control plane for human-approved AI-assisted software engineering.
```

---

## 7. Playbooks expansion and normalization

Review and update:

```txt
docs/playbooks/
```

Add or update playbooks for these workflows:

```txt
Service Pattern Replication
Architecture Contract Compliance
Cross-Service Relationship Mapping
Event Contract Archaeology
Async Workflow Reconstruction
Safe Contract Change Planner
Eventual Consistency Risk Review
Hidden Workflow Detector
Idempotency Proof Assistant
Data Ownership Violation Review
Projection Freshness Risk Review
Capability Leak Audit
Deployment Dependency Playbook
Why Is This Here Archaeology
```

Every playbook must follow this structure:

```md
# <Playbook Name>

## Purpose
What question this playbook answers.

## When to use
Concrete user situations.

## Required Cortex capabilities
List required capabilities and mark each as Implemented, Partial, or Planned.

## Inputs
Required and optional inputs.

## Workflow
Step-by-step flow.

## Evidence produced
Files, graph paths, trace-impact output, policy checks, tests, or other artifacts.

## Output
Expected artifacts or report shape.

## Guardrails
What the playbook must not assume or do.

## Current implementation status
Implemented / Partial / Planned.
```

Playbooks must be evidence-first.

They must not assume access to denied context.

They must not bypass capability checks.

---

## 8. Prompt documentation

Review and update:

```txt
docs/prompts/
```

Prompt docs should align with current architecture.

Add or update prompts for:

```txt
extractor
planner
reviewer
toolsmith
architecture compliance
service relationship mapping
event contract archaeology
```

Prompt rules:

* require structured output
* require explicit evidence
* require assumptions to be labeled
* prohibit claims based on denied or missing context
* prohibit bypassing capability checks
* avoid raw chain-of-thought storage
* distinguish facts from assumptions

---

## 9. Schema alignment

Review:

```txt
docs/schema/
```

Ensure schemas are labeled correctly:

```txt
Runtime-used
Target-only
Draft
Historical
```

Review or add schemas for:

```txt
capability-token
context-pack
evidence
proposal
approval
memory-entry
operation
policy
verification-result
resource-node
```

Rules:

* Do not break current tests.
* Do not rename runtime-consumed schemas without updating code.
* If a schema is not consumed by runtime, label it as target-only or draft.
* Keep schemas consistent with architecture docs.

---

## 10. README update

Update:

```txt
docs/README.md
```

and root `README.md` if appropriate.

The README should answer:

```txt
What is Cortex today?
What is the target architecture?
What commands exist?
What artifacts are generated?
What is implemented vs planned?
How do playbooks fit in?
How do capabilities fit in?
What are the current limitations?
```

Fix all broken links.

Do not link to files that do not exist.

---

## 11. Changelog update

Update:

```txt
docs/changelog/
```

Add a new entry for this documentation alignment.

Include:

* version alignment
* current-state refresh
* architecture/runtime boundary clarification
* playbook expansion
* prompt updates
* schema labeling updates
* README link fixes
* unresolved uncertainties

Keep historical entries intact.

---

## 12. Raw sources

Do not delete:

```txt
docs/raw-sources/
```

Treat raw sources as provenance, not canonical documentation.

If raw sources conflict with runtime behavior, runtime behavior wins.

If useful, add a mapping document:

```txt
docs/research/source-export-mapping.md
```

---

# Quality rules

## Markdown quality

Ensure:

* consistent headings
* no duplicate top-level titles inside one file
* concise but complete sections
* no broken internal links
* no stale “current version” references
* no unsupported implementation claims

## Implementation honesty

Use precise labels:

```txt
Implemented
Partially implemented
Planned
Target architecture
Historical
```

Avoid hype.

Avoid saying Cortex is a complete AI agent runtime unless the runtime proves it.

## Evidence discipline

Where documentation describes capabilities, connect them to actual runtime artifacts when possible:

```txt
CLI command
source file
schema
generated artifact
test file
graph output
trace-impact result
```

---

# Final output required

After making changes, provide a summary with:

```md
## Documentation update summary

### Changed files
- ...

### Added files
- ...

### Removed files
- ...

### Version detected
- ...

### Implemented capabilities documented
- ...

### Partially implemented capabilities documented
- ...

### Planned capabilities documented
- ...

### Broken links fixed
- ...

### Unresolved uncertainties
- ...

### Recommended follow-up issues
- ...
```

Also confirm whether all internal Markdown links resolve.
If you cannot verify something from code, say so explicitly and label it as uncertainty.
