# Evidence Model

## Purpose

The evidence model converts current graph and trace-impact outputs into reviewable proposal support.

## Current sources of evidence

Cortex v0.0.6 already generates useful evidence sources:

- `repo_signatures_all.json`
- `repo_facts.json`
- `repo_entrypoints.json`
- `repo_relations.json`
- `repo_index.json`
- `repo_architecture.md`
- `graph/nodes.json`
- `graph/edges.json`
- `graph/indexes.json`
- `graph/manifest.json`
- trace-impact output

## Evidence bundle

```json
{
  "proposal_id": "prop_2026_00018",
  "evidence": [
    {
      "type": "graph_node",
      "ref": "res:symbol:DeviceService.UpdateDeviceHandler.Handle",
      "reason": "Target symbol exists in generated graph"
    },
    {
      "type": "trace_impact",
      "ref": "trace_2026_00018",
      "reason": "Impact paths determine affected area"
    },
    {
      "type": "artifact",
      "ref": ".cortex/repo_relations.json",
      "reason": "Relation extraction supports dependency claim"
    }
  ]
}
```

## Unsupported assumptions

When evidence is weak, Cortex must state that.

```json
{
  "assumptions": [
    {
      "assumption": "No external consumers depend on this behavior.",
      "risk": "medium",
      "required_verification": "contract or integration test review"
    }
  ]
}
```

## Implemented preview

Trace-impact already returns JSON from the CLI and runtime API. Proposal generation embeds trace-impact output as evidence and writes proposal evidence files when `--out-dir` is used.
