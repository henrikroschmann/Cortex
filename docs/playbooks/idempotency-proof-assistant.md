# Idempotency Proof Assistant

## Purpose

Answer: “Can this handler, command, consumer, or retry path run more than once without corrupting state?”

## When to use

Use before changing command handlers, event consumers, retry policies, scheduled jobs, or async workflows.

## Required Cortex capabilities

- Repository analysis: Implemented.
- Resource graph and trace-impact: Implemented.
- Capability-gated context: Implemented for context packs.
- Data read/write graph quality: Partial.
- Automated proof generation: Planned.

## Inputs

- Target symbol or file.
- Capability token covering the target and impacted data paths.
- Optional retry policy, event contract, or incident reference.

## Workflow

1. Run `cortex trace-impact` from the target symbol.
2. Gather authorized context for the target, writes, reads, events, and tests.
3. Identify deduplication keys, natural IDs, transaction boundaries, and side effects.
4. Check for repeated publishes, external calls, and non-idempotent writes.
5. Record evidence, assumptions, and required tests.
6. Produce a proof summary or identify missing evidence.

## Evidence produced

- Trace-impact output.
- Graph paths to reads, writes, publishers, and subscribers.
- Context pack and authorization audit log.
- Existing tests or missing-test evidence.

## Output

- Idempotency claim.
- Supporting evidence.
- Risk classification.
- Test and verification plan.

## Guardrails

- Do not claim idempotency without write and side-effect evidence.
- Do not assume external systems are idempotent.
- Do not bypass denied context.

## Current implementation status

Partial.
