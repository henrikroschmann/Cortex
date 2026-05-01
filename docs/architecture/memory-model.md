# Memory Model

## Status

Partially implemented as a file-backed preview.

## Purpose

Memory captures reviewed engineering outcomes, not raw model thoughts.

## Current Runtime

`cortex propose --out-dir` writes:

```txt
.cortex/proposals/<proposal-id>/approval.json
.cortex/proposals/<proposal-id>/memory-update.proposed.json
```

`cortex memory accept <proposal-id>` reads the proposal directory and appends accepted entries to:

```txt
.cortex/memory/accepted-memory.jsonl
```

`cortex memory reject <proposal-id>` appends rejected proposal records to:

```txt
.cortex/memory/rejected-proposals.jsonl
```

`cortex context` can include scoped approved memory when it matches files or symbols and the capability token authorizes `read` access to `memory:<entry-id>`.

## Current Limitations

- Approval is represented by editable JSON files, not a hardened approval service.
- Review dates and invalidation triggers are recorded but not actively scheduled.
- Memory compaction, conflict resolution, expiry, and audit review are not production systems.
- The preview does not store raw chain-of-thought and should not be extended to do so.

## Target Model

Durable memory should eventually require:

- source proposal,
- evidence,
- verification result where applicable,
- explicit human decision,
- scoped claim,
- confidence,
- review date or invalidation rule,
- policy-compliant access controls.

## Rule

No human approval means no durable memory.
