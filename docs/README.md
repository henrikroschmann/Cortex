# Cortex Documentation Set — v0.1.1 Aligned

This package is an updated Cortex documentation set aligned with the current repository state:

- Package: `@cortex/cortex`
- Version: `0.1.1`
- Runtime target: Node.js `>=18.0.0`
- Current workspace surface: repository analyzer, artifact generator, resource graph, trace-impact tooling, context tier selection, capability-gated context packs, evidence-first proposal lifecycle artifacts, and human-approved memory preview commands.
- Current release surface: the v0.0.7 through v0.1.1 preview features are implemented in the package metadata version.
- Target direction: capability-oriented control plane for human-approved AI-assisted software engineering.

## Important boundary

As of the current workspace, Cortex is **not yet** a complete enforced capability runtime.

Implemented today:

- `cortex analyze`
- `.cortex` artifact generation
- RepoMix packs
- C# and TypeScript/JavaScript signature extraction hooks
- fact, entrypoint, relation, semantic index, and architecture summary generation
- graph generation and validation
- trace-impact traversal
- context tier selection
- capability token loading
- deny-by-default context read authorization
- capability-gated context pack generation
- context authorization audit log
- stable capability denial codes
- proposal operation authorization for `trace_impact` and `propose_patch`
- evidence-first proposal skeleton generation
- proposal lifecycle directory output
- pending human approval stubs
- proposed memory update artifacts
- human-approved memory accept/reject/list commands
- scoped approved-memory inclusion in context packs
- policy and verification helper modules
- schemas and design docs aligned to runtime artifacts

Target architecture:

- enforced tool invocation checks
- patch mutation enforcement
- tool generation lifecycle
- MCP server integration
- evaluation harness

## Reading order

1. `changelog/CHANGELOG.md`
2. `Cortex Current Version Deep Analysis.md`
3. `current-state/implemented-vs-target.md`
4. `doctrine/mission.md`
5. `doctrine/principles.md`
6. `decisions/ADR-0001-capability-oriented-agent-control-plane.md`
7. `architecture/system-overview.md`
8. `architecture/capability-model.md`
9. `roadmap/version-roadmap.md`
10. `roadmap/migration-plan.md`

## Roadmap baseline

`roadmap/version-roadmap.md` is the canonical staged plan. It marks the v0.0.7 through v0.1.1 scope as implemented in v0.1.1.

The implemented preview sequence is:

- `v0.0.7 — Package/API Integrity Release`
- `v0.0.8 — Analyze Pipeline Smoke Release`
- `v0.0.9 — Capability Enforcement Tightening`
- `v0.1.0 — Proposal Lifecycle Preview`
- `v0.1.1 — Human-Approved Memory Preview`

## Core principle

> No capability = no context.  
> No context = no reasoning.  
> No verification = no trust.  
> No human approval = no memory.
