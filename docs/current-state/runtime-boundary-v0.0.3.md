# Runtime Boundary — `@cortex/cortex` v0.0.6

## Status

Current runtime state as of 2026-05-01.

## Summary

As of `@cortex/cortex` v0.0.6, Cortex is best understood as a **portable repository intelligence generator with a narrow capability-gated context and proposal foundation**.

It can analyze a repository, write a `.cortex/` artifact set, generate a lightweight resource graph, expose graph-based trace-impact utilities, build capability-gated context packs, and create evidence-first proposal skeletons.

It should **not yet** be described as a complete capability-oriented control plane.

## Implemented product surface

Implemented:

- Node.js CLI and library package.
- `cortex analyze <repoPath>`.
- `cortex analyze <repoPath> --tier "<task description>"`.
- `cortex trace-impact <symbol>`.
- `.cortex` artifact generation.
- RepoMix full and compressed packs.
- C# AST/signature extraction hooks.
- TypeScript/JavaScript AST/signature extraction hooks.
- signature merging.
- fact extraction.
- entrypoint extraction.
- relation extraction.
- semantic indexing.
- graph generation.
- graph validation.
- graph loading.
- graph indexes.
- confidence normalization.
- trace-impact traversal.
- heuristic context tier selection.
- capability token loading.
- deny-by-default context read authorization.
- capability-gated context pack generation.
- context authorization audit logging.
- evidence-first proposal skeleton generation.
- policy object construction helpers.
- verification result normalization helpers.
- schemas and design documentation.

## Not yet implemented end-to-end

Not yet complete:

- enforced capability tokens across the full runtime,
- policy enforcement before every context read and tool use,
- complete proposal generation lifecycle,
- verification-to-review workflow,
- human-approved memory persistence,
- generated tool sandbox/review/activation lifecycle,
- complete MCP server integration,
- evaluation harness,
- full package smoke coverage.

## Boundary statement

Use this wording in README and docs:

> Cortex v0.0.6 is an analyzer, graph generator, context-tier selector, trace-impact foundation, capability-gated context pack builder, and evidence-first proposal skeleton generator. Full capability-oriented runtime enforcement is still being introduced incrementally.

## Why this boundary matters

The documentation describes where Cortex is going. The runtime currently implements the repository intelligence foundation.

Without this boundary, users may assume roadmap behavior already exists, especially around MCP, capability enforcement, memory, tool generation, and human approval.
