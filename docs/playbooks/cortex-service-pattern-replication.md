# Service Pattern Replication

## Purpose

Answer: “How do we create a new service using a proven service as architectural inspiration without copying accidental legacy?”

## When to use

Use when starting a new service, extracting a template from an existing service, or comparing a proposed service skeleton against an established pattern.

## Required Cortex capabilities

- Repository analysis: Implemented.
- Resource graph and trace-impact: Implemented.
- Capability-gated context: Implemented for context packs.
- Evidence-first proposal skeleton: Partial.
- Patch generation and service scaffolding: Planned.

## Inputs

- Reference service repository or path.
- Desired new service responsibility.
- Capability token authorizing read access to the reference service.
- Optional architecture rules, owners, and test expectations.

## Workflow

1. Run `cortex analyze` for the reference service.
2. Build a context pack scoped to entrypoints, domain files, contracts, tests, and deployment artifacts.
3. Identify reusable architecture patterns from `repo_entrypoints.json`, `repo_relations.json`, `repo_index.json`, and graph paths.
4. Separate reusable patterns from domain-specific behavior and legacy exceptions.
5. Create an evidence-first proposal describing the new service boundary and verification plan.
6. Have a human review the proposal before any scaffold or memory update is accepted.

## Evidence produced

- `.cortex/manifest.json`
- `.cortex/repo_entrypoints.json`
- `.cortex/repo_relations.json`
- `.cortex/repo_index.json`
- `.cortex/graph/*`
- context pack and authorization audit log
- proposal evidence and assumptions

## Output

- Service pattern summary.
- Reusable vs domain-specific vs legacy classification.
- Proposed new service boundary.
- Contract and test plan.
- Evidence-first proposal artifact.

## Guardrails

- Do not clone code blindly.
- Do not infer access to denied files.
- Do not treat naming conventions as architecture unless supported by evidence.
- Do not store pattern memory unless a human approves it.

## Current implementation status

Partial.
