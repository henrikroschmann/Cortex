# Cortex Playbooks

Playbooks are evidence-first workflows for using Cortex artifacts, graph paths, context packs, proposals, and human review. They are documentation and workflow guidance; they do not mean the v0.1.1 runtime can execute every workflow end to end.

The runtime-routable condensed versions live as Cortex skills under `src/skills/<skill-id>/SKILL.md` and are selected through `cortex skills list`, `cortex skills route`, and `cortex skills get`.

## Architecture And Boundaries

- [Service Pattern Replication](cortex-service-pattern-replication.md)
- [Architecture Contract Compliance](cortex-architecture-contract-compliance.md)
- [Cross-Service Relationship Mapping](cross-service-relationship-mapping.md)
- [Event Contract Archaeology](cortex-event-contract-archaeology.md)
- [Async Workflow Reconstruction](cortex-async-workflow-reconstruction.md)
- [Safe Contract Change Planner](cortex-safe-contract-change-planner.md)
- [Why Is This Here Archaeology](why-is-this-here-archaeology.md)
- [Architecture Review](cortex-architecture-review.md)
- [Architectural Drift Forensics](cortex-architectural-drift-forensics.md)
- [Boundary Stress Test](cortex-boundary-stress-test.md)
- [Architecture Decision Compliance](cortex-architecture-decision-compliance.md)
- [Service Extraction Candidates](cortex-service-extraction-candidates.md)
- [Ownership Boundary Conflict Review](cortex-ownership-boundary-conflict-review.md)
- [Golden Path Extraction](cortex-golden-path-extraction.md)
- [Cross-Service Migration Planner](cortex-cross-service-migration-planner.md)
- [Runtime Ownership Map](cortex-runtime-ownership-map.md)
- [Compatibility Envelope Builder](cortex-compatibility-envelope-builder.md)
- [Semantic Duplicate Detector](cortex-semantic-duplicate-detector.md)
- [Service Merge Candidate Finder](cortex-service-merge-candidate-finder.md)

## Compliance And Policy

- [Capability Leak Audit](cortex-capability-leak-audit.md)
- [Security and Policy Control](cortex-security-policy-control.md)
- [Data Ownership Violation Review](data-ownership-violation-review.md)
- [Feature Flag Blast Radius Audit](cortex-feature-flag-blast-radius-audit.md)
- [Dead Code and Dead Contract Detection](cortex-dead-code-dead-contract-detection.md)

## Delivery And Change Planning

- [Feature Development](cortex-feature-development-guide.md)
- [Refactoring Safety](cortex-refactoring-safety.md)
- [Dependency Inversion Rescue](cortex-dependency-inversion-rescue.md)
- [Change Blast Radius Budgeting](cortex-change-blast-radius-budgeting.md)
- [Test Gap From Impact Trace](cortex-test-gap-from-impact-trace.md)
- [Multi-Language Analysis](cortex-multi-language-analysis.md)
- [Deployment Dependency Playbook](deployment-dependency-playbook.md)

## Operations And Incidents

- [Bug Investigation](cortex-bug-investigation.md)
- [Reverse Incident Trace](cortex-reverse-incident-trace.md)
- [Observability Readiness Review](cortex-observability-readiness-review.md)
- [Eventual Consistency Risk Review](cortex-eventual-consistency-risk-review.md)
- [Hidden Workflow Detector](cortex-hidden-workflow-detector.md)
- [Idempotency Proof Assistant](idempotency-proof-assistant.md)
- [Projection Freshness Risk Review](projection-freshness-risk-review.md)
- [Distributed Transaction Smell Review](cortex-distributed-transaction-smell-review.md)

## Runtime And Evaluation

- [Cline + Local Ollama: Run All Cortex Playbooks](cline-ollama-run-all-playbooks.md)
- [v0.1.1 Preview](cortex-v0.1.1-preview.md)
- [Memory Evolution](cortex-memory-evolution.md)

## Required Structure

Every new or normalized playbook should include:

- Purpose
- When to use
- Required Cortex capabilities
- Inputs
- Workflow
- Evidence produced
- Output
- Guardrails
- Current implementation status

## Runtime Boundary

Current CLI support includes analysis, trace-impact, context packs, proposal skeletons, skills routing, and preview memory commands. Playbook steps that require patch generation, autonomous execution, production MCP operations, or generated tool activation are target architecture unless a runtime file proves otherwise.
