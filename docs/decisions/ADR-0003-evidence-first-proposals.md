# ADR-0003: Evidence-First Proposals

## Status

Proposed

## Context

Cortex already has graph and trace-impact functionality. This should become the evidence foundation for proposals.

A proposal should not merely sound plausible. It should cite repository facts, graph relationships, impact traces, tests, policies, and verification results.

## Decision

Every actionable Cortex proposal must include an evidence bundle.

## Current implementation leverage

Use existing graph and trace-impact artifacts:

- `graph/nodes.json`
- `graph/edges.json`
- `graph/indexes.json`
- `graph/manifest.json`
- trace-impact direct/indirect paths
- trace-impact confidence
- trace-impact risk classification
- recommended context tiers

## Proposal evidence example

```json
{
  "proposal_id": "prop_2026_00018",
  "target": "DeviceService.UpdateDeviceHandler.Handle",
  "impact": {
    "direct": [],
    "indirect": [],
    "risk": "medium",
    "required_context_tiers": []
  },
  "evidence": [
    {
      "type": "graph_node",
      "ref": "res:symbol:DeviceService.UpdateDeviceHandler.Handle",
      "reason": "Target symbol exists in generated graph"
    },
    {
      "type": "trace_impact",
      "ref": "trace_2026_00018",
      "reason": "Impact paths determine review and verification scope"
    }
  ]
}
```

## Review rule

No major unsupported claims.

If a proposal lacks evidence, it may be treated as brainstorming but not as a reviewable engineering proposal.
