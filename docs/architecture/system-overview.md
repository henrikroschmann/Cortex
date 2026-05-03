# System Overview

## Status

Partially implemented.

## Current Runtime Flow

As of `@henrikroschmann/cortex` v0.1.1, the implemented runtime flow is:

```txt
repository analyzer
  -> artifact generator
  -> resource graph
  -> trace-impact
  -> capability-gated context
  -> evidence-first proposal skeletons
  -> human-approved memory preview
```

Runtime evidence:

- `cortex analyze <repoPath>` in `src/cli.mjs`
- `analyzeRepo` in `src/lib/analyze-repo.js`
- graph modules in `src/core/graph`
- `traceImpact` in `src/tools/trace-impact/index.js`
- `buildContextPack` in `src/core/context-pack.js`
- `createProposalSkeleton` in `src/core/proposal.js`
- memory preview commands in `src/core/approved-memory.js`
- skill routing in `src/core/task-orchestrator.js`

## Target Architecture

The target architecture extends the implemented foundation:

```txt
repository analyzer
  -> artifact generator
  -> resource graph
  -> trace-impact
  -> capability-gated context
  -> evidence-first proposals
  -> verification
  -> human approval
  -> memory
  -> tool generation
```

## Implementation Boundary

| Stage | Status | Runtime mapping |
|---|---|---|
| Repository analyzer | Implemented | `cortex analyze`, `analyzeRepo` |
| Artifact generator | Implemented | `.cortex` outputs |
| Resource graph | Implemented | `graph/nodes.json`, `graph/edges.json`, `graph/indexes.json`, `graph/manifest.json` |
| Trace-impact | Implemented | `cortex trace-impact`, `traceImpact` |
| Capability-gated context | Implemented for context packs | `cortex context`, `buildContextPack` |
| Evidence-first proposals | Partially implemented | `cortex propose`, proposal skeleton/directories |
| Verification | Partially implemented | verification plans and schemas; no executor loop |
| Human approval | Partially implemented | approval stubs consumed by memory accept |
| Memory | Partially implemented | file-backed preview memory |
| Tool generation | Planned | architecture and prompt docs only |

## Explicit Non-claims

Cortex v0.1.1 does not provide full autonomous execution, production MCP integration, patch mutation enforcement, generated tool activation, or universal policy enforcement.
