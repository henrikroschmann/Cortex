---
status: current
since: 0.1.6
stability: stable
---

# Cortex Documentation Tiers

This document explains how Cortex documentation is classified by maturity.

## Overview

Cortex documentation uses four tiers:

- `docs/current/`: shipped and stable behavior
- `docs/preview/`: working but still changeable behavior
- `docs/target/`: planned architecture and roadmap direction
- `docs/deprecated/`: legacy material being phased out

Top-level documents outside those folders may still belong to one of those tiers. They should declare that tier in frontmatter.

## Current

Use `status: current` for behavior that is implemented, tested, and treated as part of the stable runtime contract.

Examples:

- `docs/current/README.md`
- `docs/current-state/implemented-vs-target.md`

## Preview

Use `status: preview` for working features or integrations that are useful today but may still change materially.

Examples:

- `docs/preview/README.md`
- preview playbooks and workflow guides

## Target

Use `status: target` for design intent and future architecture that is not yet implemented.

Examples:

- `docs/target/README.md`
- future-facing roadmap and architecture notes

## Deprecated

Use `status: deprecated` for material that still exists for migration reference but should no longer guide new work.

## Frontmatter Standard

Documentation that participates in the tier system should declare:

```markdown
---
status: current | preview | target | deprecated
since: 0.1.6
until: 0.3.0
stability: stable | experimental | planned | deprecated
---
```

Rules:

- `until` is only used for deprecated content.
- Use `stability: stable` for shipped contracts.
- Use `stability: experimental` for preview content.
- Use `stability: planned` for target-architecture documents.
- Use `stability: deprecated` for deprecated content.

## Placement Rules

When adding or editing docs:

1. Put stable runtime behavior in `docs/current/` or mark the top-level file as `status: current`.
2. Put working but unstable behavior in `docs/preview/` or mark the top-level file as `status: preview`.
3. Put design intent only in `docs/target/`.
4. Keep README links aligned with the tier decision.

For Epic 2 specifically:

- repo-map-first local defaults are current behavior
- static review and full bundles as escalation paths are current behavior
- the MCP server remains preview, so its integration guide stays preview even when it documents current routing semantics

## Practical Rule Of Thumb

- If the runtime and tests already enforce it, prefer `current`.
- If the runtime is useful but still explicitly preview, prefer `preview`.
- If it is roadmap intent only, use `target`.

## See Also

- [Main README](../README.md)
- [Runtime overview](../README.md)
- [Hardening notes](superpowers-next-hardening.md)
- [Target Architecture](./target/README.md)
