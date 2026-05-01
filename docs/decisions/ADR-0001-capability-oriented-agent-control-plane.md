# ADR-0001: Capability-Oriented Agent Control Plane

## Status

Partially Implemented

## Context

Cortex v0.1.1 implements repository analysis, graph generation, trace-impact, context tiering, capability-gated context packs, proposal operation authorization, and evidence-first proposal skeletons.

The target architecture is a full capability-oriented control plane for AI-assisted development. That broader control plane is not complete.

## Decision

Cortex will evolve toward a capability-oriented control plane.

Agents should not receive generic repository access. Every meaningful action should require an explicit capability.

## Current Implementation

Implemented:

- capability token loading and validation,
- deny-by-default authorizer,
- denied path handling,
- context pack read authorization,
- context authorization audit logs,
- proposal authorization for `trace_impact` and `propose_patch`.

Partially implemented:

- capability-gated context,
- evidence-first proposal workflow,
- memory inclusion through authorized context packs.

Planned:

- tool invocation enforcement,
- patch mutation enforcement,
- shell/network enforcement,
- generated tool lifecycle enforcement,
- production MCP enforcement,
- durable policy administration.

## Consequences

Cortex documentation and runtime names must be precise. Capability-gated context is implemented for context packs, but production-grade universal enforcement remains target architecture.
