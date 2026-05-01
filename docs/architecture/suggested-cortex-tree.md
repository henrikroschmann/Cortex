# Suggested `.cortex` Tree

This tree reflects the target structure. v0.0.6 already writes the analyzer, graph, context, and proposal foundation artifacts; do not rename working runtime outputs without migration.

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
    <context-pack-id>.json

  capabilities/
    roles/
    grants/
      active/
      expired/
    policies/

  proposals/
    <proposal-id>/
      request.json
      capability-token.json
      context-pack.json
      evidence.json
      proposed.patch
      verification.json
      approval.json
      memory-update.proposed.json

  memory/
    accepted-patterns.jsonl
    rejected-proposals.jsonl
    failures.jsonl
    decisions.jsonl
    tool-history.jsonl

  tools/
    registry.json
    generated/
      pending/
      approved/
      rejected/
```

## Migration note

Keep current v0.0.6 artifact names stable until there is a versioned manifest migration.
