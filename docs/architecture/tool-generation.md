# Tool Generation

## Status

Planned target architecture.

## Purpose

Cortex should eventually generate deterministic repo-specific tools that improve future repository analysis, graph enrichment, verification, or policy checks.

## Current Runtime

There is no implemented generated tool lifecycle in v0.1.1. Existing tools under `src/tools` are hand-authored analyzer tools shipped with the package.

The current docs and prompts may describe tool generation as a target workflow only.

## Safe Target Lifecycle

```txt
need detected
  -> tool specification
  -> human review
  -> sandbox implementation
  -> deterministic tests
  -> verification
  -> human approval
  -> tool registry
  -> monitored activation
```

## Required Future Controls

- Generated tools must declare required capabilities.
- Generated tools must default to no network access.
- Generated tools must not access denied paths.
- Generated tools must produce versioned artifacts.
- Generated tools must include tests.
- Generated tools must be approved before activation.
- Generated tools must be removable or disabled.

## Near-term Candidate

The safest first category is graph enrichment tooling, such as event publisher/subscriber extraction or test-to-symbol mapping. This remains planned until runtime code implements the lifecycle.
