# ADR-0001: Capability-Oriented Agent Control Plane

## Status

Proposed

## Context

Cortex v0.0.6 already implements a repository intelligence foundation plus the first capability-gated context and proposal-evidence runtime slices:

- artifact generation,
- graph generation,
- trace-impact,
- context tiering,
- capability-gated context packs,
- evidence-first proposal skeletons,
- policy and verification helpers.

The next architectural step is to convert this foundation into an enforced control plane for AI-assisted development.

## Decision

Cortex will evolve toward a capability-oriented agent control plane.

Agents will not receive generic repository access. Every meaningful action will require an explicit capability.

A capability answers:

```txt
Who may do what, to which resource, under which constraints, with what proof?
```

## Current implementation mapping

| Control-plane concept | Current foundation |
|---|---|
| Resource nodes | `graph/nodes.json` |
| Resource relations | `graph/edges.json` |
| Resource indexes | `graph/indexes.json` |
| Evidence source | trace-impact output |
| Context selection | context tier selection and capability-gated context packs |
| Proposal evidence | evidence-first proposal skeletons |
| Policy | policy helper modules |
| Verification | verification normalization helpers |

## Target enforcement rule

```txt
No capability = no context.
No context = no reasoning.
No verification = no trust.
No human approval = no memory.
```

## Consequences

Positive:

- stronger safety,
- clearer enterprise story,
- lower blast radius,
- better distinction from generic AI coding tools,
- natural extension of the existing graph foundation.

Negative:

- implementation complexity,
- more schemas to maintain,
- risk of documentation/runtime drift,
- more tests required.

## Near-term implementation requirement

The next enforcement milestones should tighten proposal authorization, artifact-reference authorization, and patch/tool constraints before full end-to-end agent automation.
