# Cross-Service Relationship Mapping

## Purpose

Answer: “How are these services connected through calls, events, data, tests, and deployment dependencies?”

## When to use

Use during migration planning, incident review, service extraction, contract changes, or architecture review.

## Required Cortex capabilities

- Repository analysis: Implemented.
- Resource graph and trace-impact: Implemented.
- Capability-gated context: Implemented for context packs.
- Cross-service semantic graph enrichment: Partial.
- Production topology verification: Planned.

## Inputs

- Service names, directories, symbols, or repository scope.
- Capability token for each service area.
- Optional service catalog, ownership, or deployment data.

## Workflow

1. Run `cortex analyze` for the repository or each relevant service.
2. Build authorized context packs for the service boundaries.
3. Use graph edges, relation artifacts, and trace-impact paths to map known relationships.
4. Classify relationships as call, event, data, test, config, or deployment evidence.
5. Mark missing or denied context explicitly.
6. Produce a relationship map with confidence levels.

## Evidence produced

- `repo_relations.json`
- `repo_entrypoints.json`
- `graph/nodes.json`
- `graph/edges.json`
- trace-impact paths
- context authorization audit entries

## Output

- Cross-service relationship map.
- Evidence table.
- Confidence and missing-context list.
- Recommended verification.

## Guardrails

- Do not assume runtime topology from static imports alone.
- Do not bypass service boundaries or denied context.
- Do not claim consumer relationships without graph, contract, or deployment evidence.

## Current implementation status

Partial.
