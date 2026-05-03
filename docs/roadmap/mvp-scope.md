# MVP Scope

## Current Baseline

As of `@henrikroschmann/cortex` v0.1.1, the MVP repository intelligence foundation exists:

- analyzer CLI,
- artifact generation,
- graph generation,
- trace-impact,
- context tiering,
- capability-gated context packs,
- evidence-first proposal skeletons,
- skill routing,
- human-approved memory preview,
- schema contract tests.

## Current MVP Goal

The next MVP milestone is to harden the preview authority surface without overstating it:

```txt
analyze -> graph -> trace-impact -> context -> proposal -> verification -> human approval -> memory
```

Verification, human approval, and memory are only partially implemented today.

## P0 Runtime Scope

- Keep package/API integrity covered.
- Keep analyze smoke coverage.
- Keep graph/manifest compatibility stable.
- Tighten capability enforcement around context and proposal operations.
- Add verification execution for proposal directories.
- Harden memory approval and invalidation behavior.
- Keep documentation honest about target architecture.

## Deferred

- Production MCP server.
- Autonomous execution.
- Generated tool lifecycle.
- Multi-repo memory service.
- Production policy administration.
- Patch mutation enforcement across all writes.

## Success Criteria

The hardened MVP succeeds when Cortex can:

1. analyze a fixture repository,
2. produce a valid graph,
3. deny unauthorized context by default,
4. trace impact from a target symbol,
5. create an evidence-first proposal directory,
6. execute and record verification,
7. require human approval before durable memory,
8. include only authorized memory in future context packs.
