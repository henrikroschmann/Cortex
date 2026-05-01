# Cortex Documentation Set — v0.0.6 Aligned

This package is an updated Cortex documentation set aligned with the current repository state:

- Package: `@cortex/cortex`
- Version: `0.0.6`
- Runtime target: Node.js `>=18.0.0`
- Current product surface: repository analyzer, artifact generator, resource graph, trace-impact tooling, context tier selection, capability-gated context packs, evidence-first proposal skeletons, and helper modules.
- Planning horizon: staged documentation and runtime roadmap through `v0.1.1`.
- Target direction: capability-oriented control plane for human-approved AI-assisted software engineering.

## Important boundary

As of v0.0.6, Cortex is **not yet** a complete enforced capability runtime.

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
- evidence-first proposal skeleton generation
- policy and verification helper modules
- schemas and design docs

Target architecture:

- end-to-end proposal lifecycle
- enforced tool invocation checks
- human-approved memory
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

`roadmap/version-roadmap.md` is the canonical staged plan after v0.0.6.

The next planned releases are:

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
