# Memory Model

## Current state

Human-approved durable memory is implemented as a preview surface in the current workspace.

The preview can accept or reject memory proposals from proposal directories and include scoped approved memory in context packs. It is not yet a complete production memory system.

## Purpose

Memory captures engineering outcomes, not model thoughts.

## Memory must be derived from decisions

Valid durable memory sources:

- accepted proposal,
- rejected proposal,
- failed verification,
- reviewer feedback,
- approved architecture decision,
- approved generated tool result.

## Memory entry example

```json
{
  "id": "mem_2026_00042",
  "type": "accepted_pattern",
  "scope": ["src/DeviceService/**"],
  "claim": "Device command handlers should be idempotent and safe to retry.",
  "source_proposal": "prop_2026_00018",
  "human_decision": "approval_2026_00018",
  "verification": ["dotnet test"],
  "confidence": "high",
  "created_at": "2026-05-01T12:45:00Z",
  "review_after": "2026-08-01",
  "invalidates_when": [
    "architecture rule changes",
    "handler pipeline replaced"
  ]
}
```

## Implemented preview

Proposal directories contain decision and proposed-memory records:

```txt
.cortex/proposals/<id>/approval.json
.cortex/proposals/<id>/memory-update.proposed.json
```

Then add a command:

```bash
cortex memory accept <proposal-id>
cortex memory reject <proposal-id>
cortex memory list
```

Only after approval should memory become durable.
