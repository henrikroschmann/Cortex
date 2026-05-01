# Suggested `.cortex` Tree

## Status

Partially implemented.

This tree includes current v0.1.1 outputs and target directories. Do not rename working runtime outputs without a manifest migration.

## Current Runtime Outputs

```txt
.cortex/
  manifest.json
  repo-full.xml
  repo-compressed.xml
  repo_signatures_csharp.json
  repo_signatures_ts.json
  repo_signatures_all.json
  repo_facts.json
  repo_entrypoints.json
  repo_relations.json
  repo_index.json
  repo_architecture.md
  graph/
    nodes.json
    edges.json
    indexes.json
    manifest.json
  context/
    ctx.json
    authorization-audit.jsonl
  proposals/
    <proposal-id>/
      request.json
      context-pack.json
      evidence.json
      verification.json
      approval.json
      memory-update.proposed.json
  memory/
    accepted-memory.jsonl
    rejected-proposals.jsonl
```

## Target Directories

```txt
.cortex/
  capabilities/
    roles/
    grants/
    policies/
  tools/
    registry.json
    generated/
      pending/
      approved/
      rejected/
  verification/
    <verification-id>.json
```

## Migration Note

Current artifact names are part of the runtime contract tested by the analyzer smoke tests. Add versioned migration before renaming them.
