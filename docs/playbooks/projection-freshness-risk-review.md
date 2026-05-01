# Projection Freshness Risk Review

## Purpose

Answer: “Can this projection, read model, cache, or denormalized view become stale in a way that matters?”

## When to use

Use before changing event consumers, projections, caches, reporting views, or consistency-sensitive reads.

## Required Cortex capabilities

- Repository analysis: Implemented.
- Resource graph and trace-impact: Implemented.
- Capability-gated context: Implemented for context packs.
- Event and projection extraction: Partial.
- Freshness policy enforcement: Planned.

## Inputs

- Projection, read model, consumer, or query target.
- Capability token for the producer, consumer, and read paths.
- Optional freshness SLA or product expectation.

## Workflow

1. Trace impact from producers and consumers that update the projection.
2. Gather authorized context for event contracts, handlers, reads, and tests.
3. Identify lag, retry, ordering, rebuild, and backfill assumptions.
4. Determine whether stale reads affect commands, user decisions, or reporting only.
5. Produce risk classification and verification requirements.

## Evidence produced

- Producer-consumer graph paths.
- Trace-impact output.
- Event contract references.
- Tests or missing-test notes.
- Context authorization decisions.

## Output

- Freshness risk review.
- Stale-read scenarios.
- Verification plan.
- Missing evidence and owner questions.

## Guardrails

- Do not assume eventual consistency is acceptable without product context.
- Do not claim freshness guarantees without runtime or test evidence.
- Do not bypass denied context.

## Current implementation status

Partial.
