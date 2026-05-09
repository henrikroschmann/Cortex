# Migration Plan

## Goal

Keep documentation aligned with the current v0.1.1 runtime while preserving historical records.

## Current Baseline

The current runtime includes analyzer artifacts, graph/trace-impact, capability-gated context packs, evidence-first proposal skeletons, skill routing, and human-approved memory preview commands.

Historical v0.0.3 and v0.0.6 documents may remain if clearly labeled historical. Current guidance should point to:

```txt
docs/current-state/runtime-boundary-v0.1.5.md
docs/current-state/implemented-vs-target.md
```

## Step 1: Preserve Runtime Artifact Names

Do not rename current generated artifacts until there is a versioned manifest migration.

## Step 2: Remove Stale Current-Version Claims

Docs may mention v0.0.3 and v0.0.6 only as historical changelog or migration context. Current runtime claims must say v0.1.1.

## Step 3: Keep Target Architecture Explicit

Use explicit wording:

```txt
Cortex v0.1.1 is a repository intelligence generator with graph impact analysis, capability-gated context packs, evidence-first proposal skeletons, skill routing, and preview human-approved memory commands.
```

Do not claim complete capability-oriented runtime enforcement until tool invocation, patch scope, approval, memory, MCP, and generated tool activation enforcement exist end to end.

## Step 4: Add Tests In Runtime Order

Recommended future test additions:

- verification execution,
- proposal status transitions,
- patch scope denial,
- memory invalidation,
- generated tool spec validation,
- Markdown link checking.
