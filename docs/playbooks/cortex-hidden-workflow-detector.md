# Hidden Workflow Detector

## Purpose

Answer: “Are services accidentally forming a workflow without an explicit orchestrator?”

## When to use

Use when event chains, HTTP calls, shared writes, or repeated operational incidents suggest a hidden saga or process manager.

## Required Cortex capabilities

- Repository analysis: Implemented.
- Resource graph and trace-impact: Implemented.
- Capability-gated context: Implemented for context packs.
- Event and data-flow extraction: Partial.
- Automated workflow classification: Planned.

## Inputs

- Analyzed repository graph.
- Starting service, endpoint, event, or data entity.
- Capability token for the involved services.
- Optional incident or deployment evidence.

## Workflow

1. Run `cortex trace-impact` from suspected endpoints, events, and shared data entities.
2. Inspect multi-hop flows that cross service, module, async, or data boundaries.
3. Group paths that repeatedly participate in the same business outcome.
4. Identify missing orchestration, compensation, retry, and ownership evidence.
5. Label unsupported assumptions explicitly.
6. Produce a review report with candidate hidden workflows and verification gaps.

## Evidence produced

- Trace-impact paths.
- Graph nodes and edges.
- Relation artifacts.
- Context pack exclusions.
- Incident or test references if provided.

## Output

- Hidden workflow candidates.
- Missing orchestrator analysis.
- Failure mode list.
- Required verification and ownership questions.

## Guardrails

- Do not assume every multi-hop flow is a bug.
- Do not read denied services to complete a chain.
- Do not recommend orchestration changes without evidence of risk.

## Current implementation status

Partial.
