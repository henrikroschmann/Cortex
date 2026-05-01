# Runtime Boundary — `@cortex/cortex` v0.1.1

## Status

Current runtime state as of 2026-05-01.

## Summary

As of `@cortex/cortex` v0.1.1, Cortex is best understood as a **portable repository intelligence generator with a preview capability/proposal/memory surface**.

It can analyze a repository, write a `.cortex` artifact set, generate a lightweight resource graph, expose graph-based trace-impact utilities, build capability-gated context packs, create evidence-first proposal skeletons, write reviewable proposal lifecycle directories, and accept/reject human-approved memory proposals.

It should **not yet** be described as a complete capability-oriented control plane.

## Implemented product surface

Implemented:

- Node.js CLI and library package.
- `cortex analyze <repoPath>`.
- `cortex analyze <repoPath> --skip-repomix`.
- `cortex analyze <repoPath> --tier "<task description>"`.
- `cortex trace-impact <symbol>`.
- `cortex context "<task>" --graph .cortex/graph --capability cap.json --out .cortex/context/ctx.json`.
- `cortex propose "<task>" --target <symbol> --graph .cortex/graph --capability cap.json --out-dir .cortex/proposals`.
- `cortex memory accept <proposal-id>`.
- `cortex memory reject <proposal-id>`.
- `cortex memory list`.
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
- stable capability denial codes.
- proposal operation authorization for `trace_impact` and `propose_patch`.
- evidence-first proposal skeleton generation.
- proposal lifecycle directory output.
- pending approval stubs.
- proposed memory update artifacts.
- human-approved memory accept/reject/list commands.
- scoped approved memory inclusion in context packs.
- policy object construction helpers.
- verification result normalization helpers.
- schemas and design documentation.

## Not yet implemented end-to-end

Not yet complete:

- enforced capability tokens across the full runtime,
- policy enforcement before every context read and tool use,
- patch mutation enforcement,
- verification-to-review workflow,
- generated tool sandbox/review/activation lifecycle,
- complete MCP server integration,
- evaluation harness,
- production hardening for the preview memory/proposal lifecycle.

## Boundary statement

Use this wording in README and docs:

> Cortex v0.1.1 includes the preview surface for analyzer, graph generation, context-tier selection, trace-impact, capability-gated context packs, evidence-first proposal lifecycle artifacts, and human-approved memory preview commands. Full capability-oriented runtime enforcement is still being introduced incrementally.

## Why this boundary matters

The documentation describes where Cortex is going. The runtime currently implements the repository intelligence foundation.

Without this boundary, users may assume roadmap behavior already exists, especially around MCP, capability enforcement, memory, tool generation, and human approval.</content>
<parameter name="filePath">/home/henrik/code/Cortex/docs/current-state/runtime-boundary-v0.1.1.md