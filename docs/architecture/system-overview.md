# System Overview

## Current architecture

As of v0.0.6, Cortex consists of:

```txt
CLI
  -> analyzeRepo
  -> RepoMix packs
  -> language extractors
  -> signature merge
  -> facts/entrypoints/relations
  -> semantic index
  -> architecture summary
  -> resource graph
  -> trace-impact
  -> capability-gated context packs
  -> evidence-first proposal skeletons
```

## Target architecture

Cortex should evolve into:

```txt
Repository Intelligence Foundation
  -> Capability and Policy Enforcement
  -> Context Engine
  -> Proposal Engine
  -> Verification Engine
  -> Human Review
  -> Memory Engine
  -> Tool Generation Lifecycle
```

## Updated high-level flow

```mermaid
flowchart LR
  Repo[Repository] --> Analyze[cortex analyze]
  Analyze --> Artifacts[.cortex artifacts]
  Analyze --> Graph[Resource Graph]

  Graph --> Impact[trace-impact]
  Artifacts --> Tiering[Context Tier Selection]

  Policy[Policy Helpers] --> Authorizer[Capability Authorizer - Initial Runtime Slice]
  Graph --> Context[Capability-Gated Context]
  Tiering --> Context
  Authorizer --> Context

  Context --> Proposal[Evidence-First Proposal Skeleton]
  Impact --> Proposal
  Proposal --> Verify[Verification - Target]
  Verify --> Review[Human Review - Target]
  Review --> Memory[Human-Approved Memory - Target]
```

## Boundary

Implemented:

- left side of the diagram through graph, trace-impact, context tiers, capability-gated context packs, evidence-first proposal lifecycle artifacts, approved-memory preview commands, and helper modules.

Target:

- full tool/patch enforcement, full proposal lifecycle, verification lifecycle, human memory, MCP runtime, and generated tool lifecycle.
