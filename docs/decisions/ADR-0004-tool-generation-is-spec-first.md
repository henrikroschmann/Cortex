# ADR-0004: Tool Generation Is Spec-First

## Status

Proposed

## Context

The current analyzer foundation can be improved by repo-specific deterministic tools. However, generated tools are risky if they are activated without sandboxing, tests, and review.

## Decision

Tool generation must be spec-first.

Lifecycle:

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

## Rules

- Agents may propose tool specs.
- Agents may generate code only in a sandbox workspace.
- Generated tools must declare required capabilities.
- Generated tools must have tests.
- Generated tools must default to no network access.
- Generated tools must not access denied paths.
- Generated tools must be approved before activation.

## Near-term scope

Do not implement free-form tool generation yet.

First target:

> Generate one deterministic analyzer proposal that improves graph quality.

Example:

```txt
csharp-message-flow-indexer
```

Purpose:

- extract command publishers,
- extract event publishers,
- extract subscribers/consumers,
- output `.cortex/artifacts/message-flow.json`,
- feed graph enrichment.
