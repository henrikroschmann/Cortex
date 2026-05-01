# Migration Plan

## Goal

Keep the target architecture documents aligned with the current v0.0.6 runtime without overstating planned behavior.

## Current baseline

The original v0.0.3 documentation migration has already been superseded by the v0.0.6 package state. The current baseline includes analyzer artifacts, graph/trace-impact, capability-gated context packs, and evidence-first proposal skeletons.

The file name below is historical, but the document content should remain aligned with v0.0.6 until a separate link-safe rename is performed:

```txt
docs/current-state/runtime-boundary-v0.0.3.md
```

## Step 1: Preserve current artifact names

Do not rename current generated artifacts until there is a manifest migration.

## Step 2: Align roadmap after v0.0.6

Use `docs/Cortex Current Version Deep Analysis.md` and `docs/roadmap/version-roadmap.md` as the canonical planning sources.

Next planned releases:

```txt
v0.0.7 Package/API Integrity Release
v0.0.8 Analyze Pipeline Smoke Release
v0.0.9 Capability Enforcement Tightening
v0.1.0 Proposal Lifecycle Preview
v0.1.1 Human-Approved Memory Preview
```

## Step 3: Keep runtime boundary language explicit

Use explicit wording:

```txt
Cortex v0.0.6 is an analyzer, graph generator, trace-impact foundation, capability-gated context pack builder, and evidence-first proposal skeleton generator.
```

Do not claim complete capability-oriented runtime enforcement until tool invocation, patch scope, approval, memory, MCP, and generated tool activation enforcement exist end-to-end.

## Step 4: Add tests in roadmap order

Minimum future test additions:

- package import smoke,
- analyze fixture smoke,
- artifact existence assertions,
- graph manifest assertions,
- package dry-run assertion,
- declared binary checks,
- proposal authorization denial checks,
- memory approval flow checks.
