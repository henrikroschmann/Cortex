# ADR-0003: Evidence-First Proposals

## Status

Partially Implemented

## Context

Cortex has repository artifacts, graph outputs, trace-impact, context packs, schemas, and proposal skeletons. Proposals should cite evidence instead of relying on plausible language.

## Decision

Every actionable Cortex proposal must include evidence, assumptions, scope, risk, policy context, and verification expectations.

## Current Implementation

Implemented:

- `cortex propose "<task>" --target <symbol>`,
- trace-impact evidence embedded in proposal output,
- target graph-node evidence when available,
- graph manifest evidence,
- authorization denial evidence for policy-blocked proposals,
- labeled assumptions for missing or weak evidence,
- proposal directory output with evidence and verification-plan files.

Not complete:

- patch generation,
- patch application,
- automated verification execution,
- review routing,
- merge gating,
- proposal state machine beyond generated files.

## Review Rule

If a proposal lacks evidence, it may be brainstorming but should not be treated as a reviewable engineering proposal.
