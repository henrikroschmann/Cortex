# ADR-0002: Human-Approved Memory

## Status

Proposed

## Context

Cortex aims to learn from repository work. However, memory can become stale or dangerous if it stores unverified model claims.

The current v0.0.6 runtime does not yet implement a complete human-approved memory loop.

## Decision

Durable Cortex memory may only be created from explicit human-approved or human-rejected outcomes.

Cortex may propose memory updates, but it may not commit them directly.

## Memory entry requirements

Every durable memory entry must include:

- memory id,
- type,
- claim,
- scope,
- source proposal id,
- human decision id,
- verification id where applicable,
- confidence,
- creation time,
- review-after date,
- invalidation triggers.

## Example

```json
{
  "id": "mem_2026_00042",
  "type": "accepted_pattern",
  "scope": "src/DeviceService/**",
  "claim": "Device command handlers should be idempotent and safe to retry.",
  "source_proposal": "prop_2026_00018",
  "human_decision": "approval_2026_00018",
  "verification": "verify_2026_00018",
  "confidence": "high",
  "created_at": "2026-05-01T12:45:00Z",
  "review_after": "2026-08-01",
  "invalidates_when": [
    "architecture rule changes",
    "handler pipeline replaced"
  ]
}
```

## Forbidden memory

Cortex must not store:

- raw chain-of-thought,
- secrets,
- unreviewed model assumptions,
- unscoped repo lore,
- permanent claims without invalidation rules.

## Near-term implementation

Before building full memory, implement proposal decision records:

```txt
proposals/<proposal-id>/approval.json
```

Then derive memory from those records.
