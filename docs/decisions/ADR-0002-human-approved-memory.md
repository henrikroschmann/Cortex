# ADR-0002: Human-Approved Memory

## Status

Partially Implemented

## Context

Cortex should learn from repository work without storing unreviewed model claims. Memory can become stale or unsafe if it is not scoped, evidenced, approved, and invalidatable.

## Decision

Durable Cortex memory may only be created from explicit human-approved or human-rejected outcomes.

Cortex may propose memory updates, but it may not commit them as durable memory unless an approval artifact records an approved human decision.

## Current Implementation

Implemented preview:

- proposal directories include `approval.json` and `memory-update.proposed.json`,
- `cortex memory accept <proposal-id>` requires approved proposal state,
- accepted memory is appended to `accepted-memory.jsonl`,
- rejected proposals are appended to `rejected-proposals.jsonl`,
- context packs can include scoped approved memory when authorized.

Not complete:

- production approval service,
- memory conflict handling,
- review scheduling,
- invalidation automation,
- policy administration for memory writes,
- long-term storage migration.

## Rule

No human approval means no durable memory.

Memory must not store raw chain-of-thought, secrets, unscoped lore, or unreviewed assumptions.
