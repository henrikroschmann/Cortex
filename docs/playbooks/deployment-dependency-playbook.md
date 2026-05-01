# Deployment Dependency Playbook

## Purpose

Answer: “What has to be deployed, migrated, configured, or verified together for this change to be safe?”

## When to use

Use before contract changes, database migrations, service splits, feature flags, or multi-service rollout planning.

## Required Cortex capabilities

- Repository analysis: Implemented.
- Resource graph and trace-impact: Implemented.
- Capability-gated context: Implemented for context packs.
- Deployment artifact extraction: Partial.
- Automated rollout planning: Planned.

## Inputs

- Target change, symbol, service, contract, or deployment artifact.
- Capability token covering source and deployment files.
- Optional environment, release, or migration constraints.

## Workflow

1. Analyze repository artifacts and graph paths from the target.
2. Collect authorized deployment, config, contract, test, and dependency evidence.
3. Identify services, migrations, feature flags, and runtime configuration that must align.
4. Separate hard dependencies from recommended verification.
5. Produce rollout order, risk points, and rollback questions.

## Evidence produced

- Graph paths and relation artifacts.
- Entrypoint/config/deployment files if authorized.
- Context pack exclusions.
- Existing test and verification references.

## Output

- Deployment dependency map.
- Rollout sequence.
- Verification checklist.
- Open assumptions.

## Guardrails

- Do not infer production topology from source alone.
- Do not read denied configuration.
- Do not claim rollout safety without environment evidence.

## Current implementation status

Partial.
