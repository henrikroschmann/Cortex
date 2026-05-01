# Context Engine

## Current state

Cortex v0.0.6 supports context tier selection and an initial capability-gated context pack command.

## Target state

Context generation should become more completely capability-gated and evidence-aware.

## Context pack

A context pack should be an explicit artifact:

```json
{
  "context_pack_id": "ctx_2026_00018",
  "task": "Improve the device update handler",
  "actor": "agent:cortex-planner",
  "capability_token": "cap_01HX...",
  "included": {
    "files": [],
    "symbols": [],
    "graph_nodes": [],
    "graph_edges": [],
    "rules": [],
    "tests": [],
    "memory": []
  },
  "excluded": {
    "denied_by_policy": [],
    "outside_capability": [],
    "irrelevant": []
  }
}
```

## Recommended first command

```bash
cortex context "<task>" --graph .cortex/graph --capability cap.json --out .cortex/context/ctx.json
```

## Context layers

1. task request,
2. changed files,
3. directly affected graph nodes,
4. trace-impact neighbors,
5. relevant tests,
6. applicable rules,
7. scoped memory,
8. selected context tier summary.

## First enforcement milestone

Context pack generation must exclude unauthorized resources and report why.
