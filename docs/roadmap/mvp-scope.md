# MVP Scope — Updated for v0.0.6

## Current MVP foundation already exists

Cortex already has:

- analyzer CLI,
- artifact generation,
- graph generation,
- trace-impact,
- context tiering,
- capability-gated context packs,
- evidence-first proposal skeletons,
- helper modules,
- schemas/docs.

## Revised MVP goal

The next MVP is not “build repo intelligence”.

The next MVP is:

> Harden package/API integrity, prove the analyze pipeline, and tighten capability enforcement around the existing context and proposal foundations.

## Updated P0 scope

- package/API integrity fixes,
- full analyze smoke tests,
- graph/manifest stability,
- runtime boundary docs,
- capability token runtime loading,
- deny-by-default policy authorizer,
- context pack builder,
- context read enforcement,
- trace-impact evidence export,
- proposal evidence bundle,
- proposal operation authorization,
- human-approved memory preview.

## Deferred

- human-approved durable memory,
- generated tool lifecycle,
- MCP production support,
- multi-repo memory,
- autonomous agent workflows.

## Success criteria

The next MVP succeeds when Cortex can:

1. analyze a fixture repository,
2. produce a valid graph,
3. issue/read a capability token,
4. build a context pack,
5. exclude unauthorized resources,
6. trace impact from a target symbol,
7. create an evidence-first proposal skeleton,
8. prove package imports do not run the CLI,
9. stage human-approved memory without automatic durable writes.
