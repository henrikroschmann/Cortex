# ADR-0004: Tool Generation Is Spec-First

## Status

Proposed

## Context

Cortex can be improved by deterministic repo-specific tools, especially graph enrichment tools. Generated tools are risky if activated without specification, sandboxing, tests, and human approval.

## Decision

Tool generation must be spec-first.

Target lifecycle:

```txt
need detected
  -> tool spec
  -> human review
  -> sandbox implementation
  -> tests
  -> verification
  -> human approval
  -> tool registry
```

## Current Implementation

Implemented:

- hand-authored analyzer tools under `src/tools`,
- toolsmith prompt documentation.

Not implemented:

- generated tool specification command,
- generated tool sandbox,
- generated tool activation registry,
- generated tool approval workflow,
- generated tool rollback.

## Rules

- Agents may propose tool specs.
- Generated tools must declare required capabilities.
- Generated tools must default to no network access.
- Generated tools must include tests.
- Generated tools must be approved before activation.
