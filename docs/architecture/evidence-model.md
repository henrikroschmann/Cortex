# Evidence Model

## Status

Partially implemented.

## Purpose

The evidence model turns generated repository artifacts, graph data, trace-impact output, policy decisions, and verification results into reviewable support for engineering proposals.

## Current Runtime Evidence

Cortex v0.1.1 can ground claims in:

- `repo_signatures_all.json`,
- `repo_facts.json`,
- `repo_entrypoints.json`,
- `repo_relations.json`,
- `repo_index.json`,
- `repo_architecture.md`,
- `graph/nodes.json`,
- `graph/edges.json`,
- `graph/indexes.json`,
- `graph/manifest.json`,
- trace-impact output,
- authorization audit entries,
- proposal evidence files.

## Current Proposal Evidence

`cortex propose` embeds:

- target graph-node evidence when the symbol exists,
- trace-impact evidence,
- graph manifest evidence,
- authorization denial evidence when policy blocks proposal operations,
- labeled assumptions when graph evidence is weak or missing.

With `--out-dir`, Cortex writes:

```txt
.cortex/proposals/<proposal-id>/evidence.json
```

## Target Evidence Model

The target architecture should add:

- verification result evidence,
- policy check evidence across all operations,
- test-to-symbol mapping,
- review decision evidence,
- memory provenance evidence,
- generated tool test evidence.

## Rule

If evidence is unavailable, Cortex must not silently promote an assumption into a fact.
