# Evidence-First Rules

These rules apply to architecture analysis, documentation updates, playbooks, prompts, code changes, refactoring, bug investigation, and repository intelligence tasks.

## Core principle

Do not guess when evidence can be inspected.

Every meaningful claim should be grounded in evidence, explicitly labeled as an inference, or marked as unverified.

Use this hierarchy:

1. Verified fact
2. Evidence-backed inference
3. Explicit assumption
4. Unverified claim

Never present assumptions as facts.

---

# Evidence priority

When sources conflict, prefer this order:

1. Current repository code
2. `package.json`
3. CLI command definitions
4. Package exports
5. Tests
6. Runtime-consumed schemas
7. Generated artifacts
8. Configuration files
9. Build scripts
10. Current-state documentation
11. Architecture documentation
12. ADRs / decisions
13. Roadmap
14. Research notes
15. Raw sources
16. Old documentation

Runtime code wins over documentation.

Documentation may describe intent, but code proves implementation.

A schema proves that a shape exists. It does not prove runtime behavior unless the runtime consumes, validates, generates, or depends on it.

A test proves expected or covered behavior. It does not prove production completeness by itself.

---

# Required labels

Use these labels when analyzing or documenting:

```txt
Fact
Inference
Assumption
Unverified
````

Use them like this:

```md
- Fact: `package.json` declares version `x.y.z`.
- Fact: CLI command `<command>` is registered in `<source file>`.
- Inference: `<service>` appears to depend on `<event>` because `<consumer file>` subscribes to `<event name>`.
- Assumption: The generated artifact is intended for agent context because it is written under `.cortex/artifacts/`.
- Unverified: No runtime evidence was found that durable memory is read or written.
```

For implementation status, use:

```txt
Implemented
Partially implemented
Planned
Target architecture
Historical
Draft
Unverified
```

---

# What counts as evidence

Valid evidence includes:

* source file
* function, class, method, or exported symbol
* CLI command definition
* package export
* runtime-consumed schema
* generated artifact
* test file
* configuration file
* build script
* migration file
* graph output
* trace-impact output
* logs only when explicitly provided
* documentation only as evidence of intent or history

Documentation alone is not proof of runtime behavior.

Search results alone are not proof until the referenced file or symbol is inspected.

Name similarity is not proof of a relationship.

A file existing is not proof that it is used.

---

# Evidence requirements

For architecture or capability claims, include at least one of:

```txt
source file
CLI command
package export
runtime-consumed schema
generated artifact
test file
```

For service relationship claims, include at least one of:

```txt
HTTP client or route
event producer or consumer
shared contract/schema
database access path
configuration reference
test proving interaction
deployment/config dependency
```

For implementation status claims, include:

```txt
what exists
where it exists
what is missing
status label
```

Example:

```md
| Capability | Status | Evidence | Missing |
|---|---|---|---|
| Resource graph | Partially implemented | `src/...`, `tests/...` | No verified policy enforcement at graph retrieval time |
```

---

# Missing evidence behavior

If evidence is missing, say so directly.

Use phrases like:

```txt
No runtime evidence found.
No verified consumer found.
No tests found for this behavior.
This appears to be target architecture, not implemented runtime.
This is an inference based on naming and references, not confirmed behavior.
```

Do not fill gaps with plausible-sounding claims.

Do not treat older docs as authoritative if code disagrees.

Do not silently ignore conflicting evidence.

---

# Tool-use discipline

When evidence requires inspecting files, use tools directly.

Do not repeatedly narrate planned tool use.

Do not say:

```txt
Wait, I will use read_file...
Actually, I will inspect...
Let me just call the tool...
```

Call the tool or report that tool access is unavailable.

If a tool call fails:

1. Read the error.
2. Correct the call once.
3. If it fails again, stop retrying that action.
4. Record the failed action.
5. Continue with another safe task or return a summary.

Hard limits:

* Maximum 2 read attempts per file.
* Maximum 2 edit attempts per file.
* Maximum 1 retry for terminal commands.
* Never repeat the same failed tool call with the same arguments.
* Never loop on `read_file`, `edit_file`, `ls`, `grep`, `find`, `rg`, or terminal commands.

---

# Search discipline

Search broadly before concluding absence.

For code relationships, search for:

* exact symbol names
* event names
* route names
* DTO names
* schema names
* command names
* table names
* config keys
* test references

For events, search for:

* event type name
* serialized event name
* topic/subject/stream name
* producer calls
* consumer subscriptions
* handler names
* schema references
* test fixtures

For HTTP relationships, search for:

* route path
* controller/action name
* client method
* typed client registration
* base URL config key
* generated client name
* integration tests

For database ownership, search for:

* table name
* schema name
* repository class
* migration
* query string
* ORM mapping
* stored procedure
* tests

Do not conclude “unused” after a single search.

State search limitations.

---

# Facts vs inference

Use **Fact** for directly observed evidence.

Example:

```md
Fact: `src/cli/index.ts` registers the `trace-impact` command.
```

Use **Inference** for a conclusion based on multiple facts.

Example:

```md
Inference: `InventoryService` consumes `DeviceUpdated` because a handler named `DeviceUpdatedHandler` is registered in the message consumer configuration.
```

Use **Assumption** only when continuing requires a temporary premise.

Example:

```md
Assumption: The service boundary follows the folder boundary under `src/services/device`.
```

Use **Unverified** when evidence is missing or ambiguous.

Example:

```md
Unverified: No runtime evidence was found that capability tokens are enforced during context retrieval.
```

---

# Documentation tasks

When updating documentation:

* downgrade unsupported implementation claims
* add evidence references where possible
* label target architecture clearly
* preserve historical context where useful
* do not rewrite raw sources as canonical truth
* do not delete uncertainty
* do not link to missing files
* do not call schemas runtime-used unless code consumes them

Every current-state document should distinguish:

```txt
Current runtime
Partially implemented behavior
Target architecture
Known gaps
Unverified claims
```

---

# Code tasks

When changing code:

1. Inspect surrounding code.
2. Identify existing conventions.
3. State the intended behavior.
4. Make the smallest safe change.
5. Update or add tests where practical.
6. Report verification steps.

Do not make broad refactors without evidence that they are needed.

Do not rename public APIs, events, schemas, commands, or exported types without an impact analysis.

Do not claim a change is safe unless tests or reasoning support it.

---

# Architecture tasks

When reviewing architecture:

* identify boundaries
* identify ownership
* identify allowed dependencies
* identify denied dependencies
* trace relationships through code, config, tests, or artifacts
* separate confirmed violations from suspicions
* classify severity
* propose remediation with verification steps

Do not invent relationships.

Do not infer architecture from naming alone.

Do not overstate enforcement.

---

# Event-driven tasks

When analyzing events or async workflows, always look for:

* producer
* event contract
* topic/stream/subject
* consumer
* handler
* retry behavior
* dead-letter behavior
* idempotency
* ordering assumptions
* duplicate delivery handling
* projection update
* observability
* tests

Do not assume exactly-once delivery.

Do not assume eventual consistency is safe without identifying stale-read impact.

---

# Final output discipline

For analysis tasks, include:

```md
## Evidence used
- ...

## Facts
- ...

## Inferences
- ...

## Assumptions
- ...

## Unverified
- ...

## Risks
- ...

## Recommended next steps
- ...
```

For editing tasks, include:

```md
## Change summary
- ...

## Files changed
- ...

## Evidence used
- ...

## Verification
- ...

## Unresolved uncertainties
- ...

## Failed edits
- ...
```

Never claim a file was changed unless the tool confirms it.

Never claim all links, tests, or docs were verified unless they were actually checked.
