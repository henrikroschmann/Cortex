# Changelog

## 2026-05-01 — v0.1.1 documentation alignment

### Changed

- Re-aligned documentation with the current `@henrikroschmann/cortex` v0.1.1 runtime boundary.
- Rewrote current-state docs around implemented, partially implemented, and planned capabilities.
- Rebuilt architecture docs to describe the staged system from repository analyzer through target tool generation.
- Updated ADR statuses for capability control plane, human-approved memory, evidence-first proposals, and spec-first tool generation.
- Refreshed doctrine to remove stale current-version claims and keep principles timeless.
- Normalized the required playbook set and added missing evidence-first playbooks.
- Added prompt docs for architecture compliance, service relationship mapping, and event contract archaeology.
- Added schema status labeling in `docs/schema/README.md`.
- Repaired `docs/README.md`, which contained pasted stale fragments.
- Updated roadmap and source mapping docs from stale v0.0.6 current-state language to v0.1.1.

### Unresolved uncertainties

- `docs/Cortex Current Version Deep Analysis.md` is deleted in the working tree and could not be used as a source of truth.
- Some older playbooks remain long-form examples and may still need full structural normalization beyond the required set.
- Schema labels are documented in `docs/schema/README.md`; individual JSON schemas were not renamed or structurally changed to avoid breaking runtime schema tests.

## 2026-05-01 — v0.1.1 package metadata release

### Changed

- Bumped package metadata from `0.0.6` to `0.1.1`.
- Updated package lock metadata to `0.1.1`.
- Updated current boundary documentation from workspace-preview wording to v0.1.1 release wording.
- Fixed the `trace-impact` npm script to call the CLI entrypoint after the package root became import-safe.

## 2026-05-01 — v0.1.1 preview runtime implementation

### Implemented

- Split CLI execution from package root imports:
  - `src/cli.mjs` owns Commander setup and parsing.
  - `src/index.mjs` is now an import-safe ESM library entrypoint.
- Made root package exports ESM-only until a real CJS build exists.
- Added package import tests for root, `./core`, and `./tools` exports.
- Added analyzer smoke mode:
  - `cortex analyze <repo> --no-install --skip-repomix`
  - writes placeholder RepoMix artifacts for offline/test runs.
- Added a TypeScript fixture and full analyze smoke test that validates core artifacts, graph artifacts, manifest tiers, and graph validity.
- Added stable capability authorization codes while preserving readable denial reasons.
- Added proposal authorization checks for `trace_impact` and `propose_patch`.
- Marked context artifact references as `available_if_authorized`.
- Added audit correlation ids to context authorization entries.
- Added proposal lifecycle directory output with:
  - `request.json`
  - `context-pack.json`
  - `evidence.json`
  - `verification.json`
  - `approval.json`
  - `memory-update.proposed.json`
- Added human-approved memory preview APIs and CLI commands:
  - `cortex memory accept <proposal-id>`
  - `cortex memory reject <proposal-id>`
  - `cortex memory list`
- Added scoped approved-memory inclusion in context packs.

### Boundary

Package version is now `0.1.1`.

This implements the planned v0.0.7 through v0.1.1 preview surface, but Cortex is still not a complete autonomous agent runtime. Patch mutation enforcement, generated tool activation, production MCP integration, and full tool invocation enforcement remain target architecture.

## 2026-05-01 — v0.1.1 roadmap planning alignment

### Changed

- Reconciled `roadmap/version-roadmap.md` with `Cortex Current Version Deep Analysis.md`.
- Established the canonical post-v0.0.6 sequence:
  - `v0.0.7 — Package/API Integrity Release`
  - `v0.0.8 — Analyze Pipeline Smoke Release`
  - `v0.0.9 — Capability Enforcement Tightening`
  - `v0.1.0 — Proposal Lifecycle Preview`
  - `v0.1.1 — Human-Approved Memory Preview`
- Updated current-state documentation language from stale v0.0.3 wording to the v0.0.6 baseline where appropriate.
- Clarified that the deep analysis document is an existing source analysis document, not a blank placeholder.

### Boundary

Historical note: at the time of this superseded planning entry, Cortex remained at package version `0.0.6`.

This entry is superseded by the v0.1.1 preview runtime implementation entry above.

## 2026-05-01 — v0.0.6 capability context and proposal foundation

### Implemented

- Added capability token loading and deny-by-default context read authorization.
- Added capability-gated context pack generation:
  - `cortex context "<task>" --graph .cortex/graph --capability cap.json --out .cortex/context/ctx.json`
- Added authorization audit logging for context pack generation.
- Added evidence-first proposal skeleton generation with embedded trace-impact evidence:
  - `cortex propose "<task>" --target <symbol>`
- Kept `cortex trace-impact <symbol>` as stable JSON evidence input for proposals.
- Added package smoke coverage for declared binaries and `npm pack --dry-run`.
- Updated package metadata to remove undeclared MCP/package handoff surfaces that do not have runtime files behind them.

### Current boundary

Cortex v0.0.6 is an analyzer, graph generator, trace-impact foundation, capability-gated context pack builder, and evidence-first proposal skeleton generator.

It is not yet a complete capability-oriented agent runtime.

### Still target architecture

- Full tool invocation enforcement.
- Patch mutation enforcement.
- Human-approved durable memory.
- Generated tool activation lifecycle.
- Production MCP server integration.
- Full golden-task evaluation harness.

## 2026-05-01 — v0.0.3-aligned documentation refresh

### Changed

- Reframed Cortex from a purely conceptual control plane into a staged system:
  - current: portable repository intelligence generator,
  - target: capability-oriented control plane.
- Added explicit runtime boundary for `@henrikroschmann/cortex` v0.0.3.
- Added implemented-vs-target architecture mapping.
- Added package integrity notes for missing/possibly mismatched package paths.
- Updated roadmap to start with analyzer/package hardening before capability runtime work.
- Changed recommended next version to `0.0.4 — Analyzer Integrity Release`.
- Moved capability enforcement from abstract doctrine into a staged runtime roadmap.
- Added graph evolution document to connect current graph/trace-impact to future proposal evidence.
- Added context-pack schema and approval schema.
- Updated capability model to map resource identity to existing graph artifacts.
- Updated evidence model to use current trace-impact outputs and graph artifacts.
- Clarified that MCP, proposal lifecycle, human-approved memory, and tool generation are target architecture unless wired into runtime.

### Added

- `current-state/runtime-boundary-v0.0.3.md`
- `current-state/implemented-vs-target.md`
- `current-state/package-integrity-notes.md`
- `architecture/graph-evolution.md`
- `schema/context-pack.schema.json`
- `schema/approval.schema.json`
- `roadmap/version-roadmap.md`
- `roadmap/migration-plan.md`
- `research/source-export-mapping.md`

### Preserved

- Mission/doctrine around human-approved repo intelligence.
- Capability-oriented control plane direction.
- Evidence-first proposals.
- Human-approved memory.
- Spec-first tool generation.
- Deny-by-default policy posture.
- “No capability = no context” principle.

### Removed from canonical claims

The following should remain research/time-sensitive notes, not doctrine:

- exact model availability,
- exact hardware pricing,
- Autotune performance claims,
- Framework purchase justification,
- precise implementation timeline estimates.

### Important correction

The earlier documentation package could be read as if Cortex was starting from zero. This update corrects that.

Cortex already has:

- analyzer CLI,
- `.cortex` artifact generation,
- graph generation,
- trace-impact,
- context tiering,
- policy/verification helpers.

The next architectural step is not “build repo intelligence”.

The next architectural step is:

> promote existing repo intelligence into capability-gated context and evidence-first proposal workflows.
