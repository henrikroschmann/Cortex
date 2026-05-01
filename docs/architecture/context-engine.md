# Context Engine

## Status

Implemented for capability-gated context pack generation; partially implemented for the broader target context engine.

## Current Runtime

`cortex context "<task>"` calls `buildContextPack` and reads:

- a generated graph directory,
- an optional capability token,
- optional approved memory directory.

It writes:

- a context pack JSON file when `--out` is provided,
- an authorization audit log beside the context pack unless `--audit-log` is specified.

## Current Behavior

- Missing or invalid capability tokens deny all graph-node reads.
- Denied paths exclude matching graph nodes.
- Allowed graph nodes determine included files, symbols, and graph edges.
- Artifact paths are referenced as `available_if_authorized`; they are not automatically hydrated.
- Scoped approved memory is included only when matching scope and authorized.
- Excluded resources are grouped by `denied_by_policy`, `outside_capability`, and `irrelevant`.

## Target Context Engine

The target engine should also:

- select context from trace-impact scope,
- enforce every artifact read,
- enforce every memory read,
- explain missing context before planning,
- link context packs to proposals and verification results,
- support production policy decisions.

## Guardrail

No context pack should imply access to denied or missing files. When context is unavailable, prompts and playbooks must label that gap explicitly.
