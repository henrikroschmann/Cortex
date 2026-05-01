---
name: update-current-state-docs
description: Update Cortex current-state documentation so it reflects the current runtime, package version, CLI surface, package exports, generated artifacts, implemented features, partial features, planned features, known gaps, and test status.
invokable: true
---

# Update Cortex Current-State Documentation

You are working in the Cortex repository.

Your task is to update and align all documentation under:

```txt
docs/current-state/
````

The goal is to make the current-state docs accurate, evidence-based, and clearly separated from target architecture.

---

# Core rule

Do not invent implemented features.

Every current-state claim must be classified as one of:

```txt
Implemented
Partially implemented
Planned
Target architecture
Historical
Unverified
```

If runtime evidence is missing, label the claim as **Planned**, **Target architecture**, or **Unverified**.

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
9. Existing `docs/current-state/`
10. Existing docs under `/docs`
11. Raw sources under `docs/raw-sources/`

When sources conflict:

* Runtime code wins over documentation.
* Package version in `package.json` wins over stale version claims.
* CLI command definitions win over README examples.
* Runtime-consumed schemas win over schema descriptions.
* Existing docs may be stale.

---

# Required discovery phase

Before editing files, inspect and summarize:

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
generated artifacts
schema files
test files
current-state docs
stale version references
```

Do not edit documentation until this discovery is complete.

---

# Files to update or create

Update or create these files as needed:

```txt
docs/current-state/README.md
docs/current-state/runtime-boundary-<version>.md
docs/current-state/implemented-vs-target.md
docs/current-state/known-gaps.md
docs/current-state/test-coverage.md
docs/current-state/cli-surface.md
docs/current-state/package-exports.md
docs/current-state/generated-artifacts.md
```

Use the package version from `package.json` for `<version>`.

Normalize version filenames if needed, but do not delete historical files unless clearly superseded and safe to remove.

Historical files may remain, but they must be clearly labeled as historical.

---

# Required current-state model

The current-state docs must answer:

```txt
What is Cortex today?
What package version is documented?
What runtime target exists?
What CLI commands exist?
What package exports exist?
What artifacts are generated?
What graph capabilities exist?
What trace-impact capabilities exist?
What context/proposal capabilities exist?
What is implemented?
What is partially implemented?
What is planned?
What is explicitly not implemented?
What tests prove behavior?
What gaps remain?
What should be built next?
```

---

# Runtime boundary document

Create or update:

```txt
docs/current-state/runtime-boundary-<version>.md
```

It must include:

```md
# Runtime Boundary: Cortex <version>

## Status
Current runtime boundary

## Package
- Name:
- Version:
- Runtime target:

## CLI surface
- ...

## Package exports
- ...

## Implemented capabilities
- ...

## Partially implemented capabilities
- ...

## Planned / target capabilities
- ...

## Explicit non-goals today
- ...

## Runtime evidence
- Source:
- CLI:
- Tests:
- Schemas:
- Generated artifacts:

## Known gaps
- ...

## Unverified areas
- ...
```

Do not claim that Cortex is a complete autonomous AI agent runtime unless runtime code proves it.

---

# Implemented-vs-target matrix

Create or update:

```txt
docs/current-state/implemented-vs-target.md
```

It must include a matrix like:

```md
| Capability | Status | Runtime evidence | Notes |
|---|---|---|---|
| Repository analysis | Implemented / Partial / Planned | ... | ... |
| Artifact generation | Implemented / Partial / Planned | ... | ... |
| Resource graph | Implemented / Partial / Planned | ... | ... |
| Trace impact | Implemented / Partial / Planned | ... | ... |
| Capability-gated context | Implemented / Partial / Planned | ... | ... |
| Evidence-first proposals | Implemented / Partial / Planned | ... | ... |
| Verification | Implemented / Partial / Planned | ... | ... |
| Human approval | Implemented / Partial / Planned | ... | ... |
| Durable memory | Implemented / Partial / Planned | ... | ... |
| Tool generation | Implemented / Partial / Planned | ... | ... |
| MCP runtime | Implemented / Partial / Planned | ... | ... |
```

Guardrails:

* Do not mark durable memory as implemented unless runtime proves write, read, approval, and invalidation.
* Do not mark MCP runtime as implemented unless runtime proves server/tools exist.
* Do not mark generated tool lifecycle as implemented unless runtime proves generation, validation, lifecycle, and invocation.
* Do not mark proposal lifecycle as complete unless runtime proves creation, evidence attachment, verification, approval, and execution boundaries.

---

# Current-state README

Update:

```txt
docs/current-state/README.md
```

It must guide readers to:

* runtime boundary
* implemented-vs-target matrix
* CLI surface
* package exports
* generated artifacts
* known gaps
* test coverage

It must clearly distinguish:

```txt
Current runtime
Target architecture
Historical notes
Unverified claims
```

---

# CLI surface

Create or update:

```txt
docs/current-state/cli-surface.md
```

Document each CLI command with:

```md
## `<command>`

### Status
Implemented / Partial / Planned / Unverified

### Purpose
...

### Inputs
...

### Outputs
...

### Generated artifacts
...

### Runtime evidence
- CLI definition:
- Source:
- Tests:

### Known limitations
...
```

Only list commands found in runtime code.

---

# Package exports

Create or update:

```txt
docs/current-state/package-exports.md
```

Document each package export found in `package.json` and runtime source.

For each export:

```md
## `<export>`

### Status
Implemented / Partial / Unverified

### Purpose
...

### Runtime evidence
- package.json:
- source file:

### Notes
...
```

---

# Generated artifacts

Create or update:

```txt
docs/current-state/generated-artifacts.md
```

Document artifacts produced by the runtime.

For each artifact:

```md
## `<artifact path or name>`

### Status
Implemented / Partial / Unverified

### Producer
CLI command or source file.

### Consumer
Runtime code, docs, tests, or unknown.

### Schema
Schema file if applicable.

### Runtime evidence
- Source:
- Tests:

### Notes
...
```

Do not claim an artifact is consumed unless runtime code proves it.

---

# Test coverage

Create or update:

```txt
docs/current-state/test-coverage.md
```

Document:

* test framework if detectable
* test files
* runtime behavior covered by tests
* gaps in test coverage
* tests that describe expected but not complete behavior

Do not overstate test confidence.

---

# Known gaps

Create or update:

```txt
docs/current-state/known-gaps.md
```

Include:

* verified gaps
* unverified areas
* risky stale docs
* target features not yet implemented
* recommended next steps

---

# Version alignment

Update stale version references inside `docs/current-state/`.

Rules:

* Replace obsolete current-version claims with the package version from `package.json`.
* Preserve old versions in historical changelog-style content.
* Label historical docs clearly.
* Do not alter historical records unless they falsely describe themselves as current.

---

# Evidence discipline

Where possible, connect claims to concrete artifacts:

```txt
CLI command
source file
schema file
generated artifact
test file
package export
```

Avoid vague claims like:

```txt
Cortex supports X.
```

Prefer:

```txt
Cortex currently generates <artifact> through <command/source>.
```

or:

```txt
Cortex has target documentation for <capability>, but no verified runtime implementation was found.
```

---

# Link and consistency requirements

After editing:

* Fix internal links inside `docs/current-state/`.
* Do not link to files that do not exist.
* Ensure related-document links use correct relative paths.
* Ensure current version references are consistent.
* Ensure terminology is consistent:

  * runtime boundary
  * current state
  * implemented
  * partial
  * planned
  * target architecture
  * resource graph
  * trace-impact
  * capability-gated context
  * evidence-first proposal
  * verification
  * approval
  * memory
  * tool generation

---

# Final output required

After making changes, return:

```md
## Current-state documentation update summary

### Changed files
- ...

### Added files
- ...

### Historical files labeled
- ...

### Version detected
- ...

### CLI commands documented
- ...

### Package exports documented
- ...

### Generated artifacts documented
- ...

### Implemented capabilities documented
- ...

### Partially implemented capabilities documented
- ...

### Planned / target capabilities documented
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

If you cannot verify a capability from code, say so explicitly and label it as an uncertainty.

