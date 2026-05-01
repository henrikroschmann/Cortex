# Why Is This Here Archaeology

## Purpose

Answer: “Why does this file, branch, field, handler, or dependency exist, and is it still needed?”

## When to use

Use for legacy code reviews, deletion candidates, unexplained contracts, duplicated logic, or confusing architecture exceptions.

## Required Cortex capabilities

- Repository analysis: Implemented.
- Resource graph and trace-impact: Implemented.
- Capability-gated context: Implemented for context packs.
- Git/history archaeology: Partial through repository state only.
- Automated deletion proof: Planned.

## Inputs

- Target file, symbol, field, dependency, or contract.
- Capability token for the target and impact scope.
- Optional issue, incident, commit, or ADR references.

## Workflow

1. Locate the target in graph nodes, facts, relations, and semantic index.
2. Run trace-impact from the target or adjacent symbols.
3. Gather authorized context for callers, tests, configs, contracts, and docs.
4. Identify evidence for current use, historical intent, and deletion risk.
5. Label unknowns instead of inventing rationale.
6. Produce an archaeology report and recommended next verification.

## Evidence produced

- Graph paths.
- Relation and semantic index references.
- Tests and configs if authorized.
- ADR/doc references if present.
- Missing evidence list.

## Output

- Current purpose hypothesis.
- Evidence supporting or weakening the hypothesis.
- Deletion or refactor risk.
- Verification and owner questions.

## Guardrails

- Do not infer intent from names alone.
- Do not delete or recommend deletion without impact evidence.
- Do not use denied context.

## Current implementation status

Partial.
