---
name: update-playbooks
description: Update and normalize Cortex playbook documentation so every playbook is evidence-first, capability-aware, and aligned with the current runtime and target architecture.
invokable: true
---

# Update Cortex Playbooks

You are working in the Cortex repository.

Your task is to update and normalize all documentation under:

```txt
docs/playbooks/
````

The goal is to make Cortex playbooks consistent, evidence-first, capability-aware, and honest about current implementation status.

---

# Core rule

Do not invent implemented capabilities.

Every playbook must clearly state whether it is:

```txt
Implemented
Partially implemented
Planned
Target architecture
Unverified
```

A playbook may describe a target workflow, but it must not imply that all required runtime capabilities exist today.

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
8. `docs/current-state/`
9. `docs/architecture/`
10. `docs/Cortex Current Version Deep Analysis.md`
11. Existing `docs/playbooks/`
12. Raw sources under `docs/raw-sources/`

When sources conflict:

* Runtime code wins over documentation.
* Current-state docs are useful only if aligned with runtime.
* Architecture docs may describe target architecture; do not treat target architecture as implemented.
* Existing playbooks may be stale.

---

# Required discovery phase

Before editing files, inspect and summarize:

```txt
existing playbooks
current package version
available CLI commands
available package exports
available graph capabilities
available trace-impact capabilities
available context/proposal capabilities
available capability/policy behavior
available schemas
relevant tests
current-state capability matrix if present
architecture status labels if present
```

Do not edit playbooks until this discovery is complete.

---

# Playbooks to add or update

Ensure these playbooks exist and follow the required structure:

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

Use kebab-case filenames unless the repository already has a clear naming convention.

Suggested filenames:

```txt
service-pattern-replication.md
architecture-contract-compliance.md
cross-service-relationship-mapping.md
event-contract-archaeology.md
async-workflow-reconstruction.md
safe-contract-change-planner.md
eventual-consistency-risk-review.md
hidden-workflow-detector.md
idempotency-proof-assistant.md
data-ownership-violation-review.md
projection-freshness-risk-review.md
capability-leak-audit.md
deployment-dependency-playbook.md
why-is-this-here-archaeology.md
```

---

# Required playbook structure

Every playbook must use this structure:

```md
# <Playbook Name>

## Purpose
What question this playbook answers.

## When to use
Concrete user situations.

## Required Cortex capabilities
| Capability | Required level | Current status | Evidence |
|---|---|---|---|

## Inputs

### Required
- ...

### Optional
- ...

## Workflow
1. ...
2. ...
3. ...

## Evidence produced
- ...

## Output
Expected artifacts or report shape.

## Guardrails
What the playbook must not assume or do.

## Current implementation status
Implemented / Partially implemented / Planned / Target architecture / Unverified.

## Unresolved uncertainties
- ...
```

---

# Capability status rules

Use these labels:

```txt
Implemented
Partially implemented
Planned
Target architecture
Unverified
```

Status must be based on runtime evidence.

Examples:

* If graph generation exists but relationship analysis is incomplete, mark graph-dependent playbooks as **Partially implemented**.
* If trace-impact exists but does not cover all relation types, mark trace-dependent playbooks as **Partially implemented**.
* If capability-gated context is only documented but not enforced in runtime, mark as **Planned** or **Target architecture**.
* If proposal skeletons exist but no complete proposal lifecycle exists, mark proposal-dependent playbooks as **Partially implemented**.
* If durable memory requires human approval but no runtime implementation exists, mark memory-dependent playbooks as **Planned** or **Target architecture**.
* If MCP tools are documented but no runtime MCP server exists, mark MCP-dependent workflows as **Planned** or **Target architecture**.

---

# Playbook content requirements

All playbooks must be:

* evidence-first
* capability-aware
* explicit about required inputs
* explicit about missing context
* explicit about assumptions
* safe under denied context
* clear about output shape
* honest about current implementation status

All playbooks must avoid:

* assuming access to denied context
* bypassing capability checks
* inventing service relationships
* treating documentation as runtime truth
* claiming a feature is implemented because a schema exists
* storing raw chain-of-thought as memory
* performing autonomous execution without approval
* recommending unverified code changes as safe

---

# Required playbook definitions

## Service Pattern Replication

Purpose:

```txt
Create a new service using one or more existing services as architectural inspiration.
```

Must cover:

* source service discovery
* reusable patterns
* anti-patterns not to copy
* API, event, persistence, configuration, and test conventions
* target service skeleton
* evidence-first implementation plan

Guardrails:

* Do not blindly copy implementation details.
* Do not infer patterns from one file without corroborating evidence.
* Do not treat one service as canonical unless the repository shows it is the intended pattern.

---

## Architecture Contract Compliance

Purpose:

```txt
Determine whether a service violates predefined architectural rules.
```

Must cover:

* contract/rule input
* evidence gathering
* allowed/denied dependency checks
* BFF orchestration detection
* ownership boundary checks
* severity labeling
* remediation plan

Guardrails:

* Do not claim violation without evidence.
* Distinguish confirmed violation from suspicion.
* Distinguish architecture rule breach from intentional exception.

---

## Cross-Service Relationship Mapping

Purpose:

```txt
Find how one or more services are related through events, HTTP requests, shared data, configuration, deployment, or tests.
```

Must cover:

* event producers and consumers
* HTTP clients and routes
* shared schemas/contracts
* database ownership and cross-service reads/writes
* configuration references
* deployment dependencies
* tests that reveal relationship assumptions

Guardrails:

* Do not invent relationships.
* Mark inferred relationships explicitly.
* Do not treat name similarity as proof of a relationship.

---

## Event Contract Archaeology

Purpose:

```txt
Reconstruct the history, shape, producers, consumers, and risk profile of an event contract.
```

Must cover:

* event name discovery
* schema discovery
* producer traces
* consumer traces
* versioning
* backwards compatibility
* dead or legacy event detection
* test coverage

Guardrails:

* Do not claim an event is unused solely because one search misses it.
* Distinguish current usage from historical usage.

---

## Async Workflow Reconstruction

Purpose:

```txt
Reconstruct an end-to-end async workflow across commands, events, consumers, retries, projections, and side effects.
```

Must cover:

* command source
* event chain
* consumers
* retry and dead-letter behavior
* idempotency
* projection updates
* observable failure points
* ordering and duplicate-message assumptions

Guardrails:

* Do not assume exactly-once delivery.
* Do not treat a happy-path event chain as the full workflow.

---

## Safe Contract Change Planner

Purpose:

```txt
Plan a safe change to an API, event, schema, DTO, message, or shared contract.
```

Must cover:

* impacted producers
* impacted consumers
* compatibility strategy
* versioning strategy
* rollout plan
* tests required
* fallback plan
* observability needed

Guardrails:

* Do not recommend breaking changes without a migration path.
* Do not assume all consumers are discoverable from code alone.

---

## Eventual Consistency Risk Review

Purpose:

```txt
Identify consistency windows, stale reads, ordering assumptions, reconciliation needs, and user-visible risk.
```

Must cover:

* write path
* async propagation
* projection freshness
* user-visible stale states
* reconciliation
* observability
* retry, duplicate, and out-of-order behavior

Guardrails:

* Do not call an async workflow safe without identifying stale-read impact.
* Do not assume read models update synchronously.

---

## Hidden Workflow Detector

Purpose:

```txt
Find workflows hidden in controllers, BFFs, jobs, event handlers, database triggers, scripts, or configuration.
```

Must cover:

* orchestration hotspots
* cross-boundary calls
* side effects
* hidden coupling
* implicit workflows
* missing ownership
* risky transaction boundaries

Guardrails:

* Do not assume all workflows are named explicitly.
* Do not ignore jobs, migrations, scripts, or tests.

---

## Idempotency Proof Assistant

Purpose:

```txt
Determine whether a handler, command, job, or workflow is idempotent under retries, duplicate messages, and partial failures.
```

Must cover:

* idempotency key
* deduplication store
* natural idempotency
* side effects
* external calls
* retry behavior
* failure-after-commit cases
* test evidence

Guardrails:

* Do not call a workflow idempotent because it usually succeeds.
* Do not ignore side effects outside the database.

---

## Data Ownership Violation Review

Purpose:

```txt
Detect whether a service reads or writes data it does not own.
```

Must cover:

* table/schema ownership
* direct database access
* shared database patterns
* read model exceptions
* migration path
* allowed exceptions if documented

Guardrails:

* Do not claim violation without ownership evidence.
* Distinguish read-only reporting access from domain ownership.

---

## Projection Freshness Risk Review

Purpose:

```txt
Assess whether projections/read models can become stale, misleading, unsafe, or inconsistent.
```

Must cover:

* source of truth
* projection builder
* update triggers
* lag tolerance
* stale-read impact
* freshness indicators
* reconciliation path

Guardrails:

* Do not assume projection freshness without evidence.
* Do not hide stale-read risk behind “eventual consistency” language.

---

## Capability Leak Audit

Purpose:

```txt
Find whether context, tools, memory, or operations are exposed without proper capability checks.
```

Must cover:

* requested capability
* granted capability
* context retrieved
* denied context
* tool invocation
* memory write
* enforcement point
* audit evidence

Guardrails:

* Do not assume enforcement exists because policy docs exist.
* Do not recommend access to denied context.
* Do not treat logging as enforcement.

---

## Deployment Dependency Playbook

Purpose:

```txt
Map deployment order, configuration dependencies, migration dependencies, contract rollout sequencing, and rollback constraints.
```

Must cover:

* deployment units
* config flags
* database migrations
* event/API compatibility
* package/version dependencies
* rollback constraints
* operational checks

Guardrails:

* Do not assume services can be deployed independently without contract evidence.
* Do not ignore feature flags and migrations.

---

## Why Is This Here Archaeology

Purpose:

```txt
Explain why code, configuration, schema, generated artifact, or documentation exists by tracing origin, usage, references, and historical context.
```

Must cover:

* direct references
* indirect references
* tests
* docs
* changelog/ADR hints
* generated artifact lineage
* removal risk

Guardrails:

* Do not delete or mark obsolete solely because references are hard to find.
* Distinguish unused, legacy, generated, and intentionally reserved artifacts.

---

# Playbook index

Create or update:

```txt
docs/playbooks/README.md
```

It must include:

```md
# Cortex Playbooks

## Purpose
What Cortex playbooks are and how they guide evidence-first software engineering workflows.

## How to use playbooks
How a human or AI assistant should invoke and follow a playbook.

## Status model
Explanation of Implemented, Partially implemented, Planned, Target architecture, and Unverified.

## Playbook index
| Playbook | Status | Primary use | Required capabilities |
|---|---|---|---|
```

The index must link only to existing files.

---

# Evidence discipline

Each playbook should refer to actual runtime capabilities where possible:

```txt
CLI command
source file
schema file
generated artifact
test file
package export
graph output
trace-impact result
```

If runtime evidence is missing, say:

```txt
No verified runtime evidence found for this capability.
```

Prefer:

```txt
This playbook is currently target architecture because capability-gated context is documented but no runtime enforcement evidence was found.
```

over:

```txt
Cortex supports capability-gated context.
```

---

# Link and consistency requirements

After editing:

* Fix internal links inside `docs/playbooks/`.
* Do not link to files that do not exist.
* Ensure every listed playbook has a file.
* Ensure every playbook file appears in the README index.
* Ensure terminology is consistent:

  * capability
  * context
  * evidence
  * proposal
  * verification
  * approval
  * memory
  * resource graph
  * trace-impact
  * contract
  * service relationship
  * ownership
  * idempotency
  * projection freshness

---

# Final output required

After making changes, return:

```md
## Playbook documentation update summary

### Changed files
- ...

### Added files
- ...

### Removed files
- ...

### Existing playbooks normalized
- ...

### New playbooks added
- ...

### Version detected
- ...

### Implemented playbooks
- ...

### Partially implemented playbooks
- ...

### Planned / target playbooks
- ...

### Runtime evidence used
- ...

### Broken links fixed
- ...

### Unresolved uncertainties
- ...

### Recommended follow-up issues
- ...
```

If you cannot verify a playbook capability from code, say so explicitly and label it as an uncertainty.

