# Version Roadmap

This roadmap is reconciled with `docs/Cortex Current Version Deep Analysis.md`.

Current package baseline:

- Package: `@cortex/cortex`
- Current version: `0.1.1`
- Current release surface: analyzer, graph, trace-impact, capability-gated context packs, evidence-first proposal lifecycle artifacts, and human-approved memory preview commands.

## v0.0.4 — Analyzer Integrity Release

Status: complete in the current v0.0.6 baseline.

Goal: make the analyzer/package surface reliable.

Delivered scope:

- package layout cleanup,
- smoke tests for declared binaries,
- `npm pack --dry-run` coverage,
- README implemented-vs-planned clarification,
- graph manifest/versioning hardening,
- current runtime boundary documentation.

## v0.0.5 — Capability Context Release

Status: complete as the first capability enforcement slice in the current v0.0.6 baseline.

Goal: introduce deny-by-default context read enforcement.

Delivered scope:

- capability token loading,
- operation/resource authorization,
- policy deny-by-default behavior,
- context pack builder,
- context read authorization,
- context exclusion reasons,
- authorization audit log.

Key deliverable:

```bash
cortex context "<task>" --capability cap.json --graph .cortex/graph
```

## v0.0.6 — Proposal Evidence Release

Status: current baseline.

Goal: connect graph/trace-impact evidence to proposal review.

Delivered scope:

- evidence-first proposal skeleton generation,
- trace-impact evidence integration,
- graph target evidence,
- graph manifest evidence,
- verification plan sourced from capability token metadata,
- package smoke coverage for the declared runtime surface.

Key deliverable:

```bash
cortex propose "<task>" --target <symbol>
```

## v0.0.7 — Package/API Integrity Release

Status: implemented.

Goal: fix package/API trust issues before more feature work.

Scope:

- split CLI behavior from library imports,
- fix ESM/CJS export honesty,
- add package import tests,
- fix stale docs and broken README links,
- clean package/documentation trust issues before feature expansion.

Key checks:

```txt
import('@cortex/cortex') does not run CLI
import('@cortex/cortex/core') works
import('@cortex/cortex/tools') works
bin cortex --help works
npm pack --dry-run works
```

## v0.0.8 — Analyze Pipeline Smoke Release

Status: implemented.

Goal: prove the main analyzer command works end-to-end against fixtures.

Scope:

- add fixture repositories,
- add full `cortex analyze` smoke coverage,
- assert expected artifacts and graph validity,
- add or plan a `--skip-repomix`/test-friendly path if needed.

Key checks:

```txt
manifest.json exists
repo_signatures_all.json exists
repo_facts.json exists
repo_entrypoints.json exists
repo_relations.json exists
repo_index.json exists
repo_architecture.md exists
graph/nodes.json exists
graph/edges.json exists
graph/indexes.json exists
graph/manifest.json exists
graph validation passes
```

## v0.0.9 — Capability Enforcement Tightening

Status: implemented as a preview.

Goal: close the gaps between capability-gated context and broader capability semantics.

Scope:

- authorize proposal operations,
- authorize or qualify artifact references in context packs,
- add stable denial reason codes,
- add audit correlation ids,
- start enforcing command/network constraints where represented.

Important boundary:

This release tightens enforcement, but it still should not be marketed as a complete autonomous agent runtime.

## v0.1.0 — Proposal Lifecycle Preview

Status: implemented as a preview.

Goal: promote proposal skeletons into reviewable proposal directories.

Scope:

- write proposal directory output,
- write evidence files,
- write verification plans,
- write approval stubs,
- write memory-update proposal artifacts,
- keep human approval mandatory,
- do not write durable memory automatically.

Key artifact shape:

```txt
.cortex/proposals/<proposal-id>/
  request.json
  context-pack.json
  evidence.json
  verification.json
  approval.json
  memory-update.proposed.json
```

## v0.1.1 — Human-Approved Memory Preview

Status: implemented as a preview.

Goal: introduce the first durable memory flow without allowing unapproved model claims to persist.

Scope:

- add approve/reject flow,
- introduce durable approved-memory schema,
- add review-after and invalidation metadata,
- allow context packs to include scoped approved memory.

Key deliverable:

```bash
cortex memory accept <proposal-id>
```

Important boundary:

Durable memory must come from explicit human-approved or human-rejected outcomes. Cortex should propose memory updates, not self-authorize them.
