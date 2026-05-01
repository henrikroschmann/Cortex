# Data Ownership Violation Review

## Purpose

Answer: “Is this service or module reading or writing data it should not own?”

## When to use

Use during service boundary reviews, data model refactors, migration planning, or incident analysis involving shared tables or duplicated state.

## Required Cortex capabilities

- Repository analysis: Implemented.
- Resource graph and trace-impact: Implemented.
- Capability-gated context: Implemented for context packs.
- Data ownership policy enforcement: Planned.
- Data read/write extraction: Partial.

## Inputs

- Target service, module, table, entity, or repository file.
- Ownership rules if available.
- Capability token covering the relevant graph scope.

## Workflow

1. Analyze the repository and load graph evidence.
2. Trace impact from suspected data entities or write paths.
3. Compare observed reads/writes with declared ownership rules.
4. Separate direct violations from allowed projections, caches, and integration contracts.
5. Label missing ownership evidence.
6. Produce a violation review with remediation options.

## Evidence produced

- Graph nodes and edges.
- Trace-impact paths.
- Relation artifacts.
- Ownership rules or their absence.
- Context pack exclusions.

## Output

- Possible ownership violations.
- Evidence table.
- Risk and blast-radius notes.
- Recommended verification and owner questions.

## Guardrails

- Do not infer ownership from directory names alone.
- Do not inspect denied data paths.
- Do not recommend data migration without explicit ownership review.

## Current implementation status

Partial.
