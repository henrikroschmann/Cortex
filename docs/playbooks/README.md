# Cortex Playbooks

A collection of Cortex playbooks demonstrating workflow patterns, architecture analysis, and system-level intelligence.

## Existing playbooks

- [v0.1.1 Preview Playbook](cortex-v0.1.1-preview.md)
- [Feature Development Playbook](cortex-feature-development-guide.md)
- [Refactoring Safety Playbook](cortex-refactoring-safety.md)
- [Security & Policy Control Playbook](cortex-security-policy-control.md)
- [Architecture Review Playbook](cortex-architecture-review.md)
- [Bug Investigation Playbook](cortex-bug-investigation.md)
- [Memory Evolution Playbook](cortex-memory-evolution.md)
- [Multi-Language Analysis Playbook](cortex-multi-language-analysis.md)

## New system and architecture playbooks

- [Service Pattern Replication Playbook](cortex-service-pattern-replication.md)
- [Architecture Contract Compliance Playbook](cortex-architecture-contract-compliance.md)
- [Service Relationship Mapping Playbook](cortex-service-relationship-mapping.md)
- [Event Contract Archaeology Playbook](cortex-event-contract-archaeology.md)
- [Async Workflow Reconstruction Playbook](cortex-async-workflow-reconstruction.md)
- [Safe Contract Change Planner Playbook](cortex-safe-contract-change-planner.md)
- [Architectural Drift Forensics Playbook](cortex-architectural-drift-forensics.md)
- [Boundary Stress Test Playbook](cortex-boundary-stress-test.md)
- [Architecture Decision Compliance Playbook](cortex-architecture-decision-compliance.md)
- [Capability Leak Audit Playbook](cortex-capability-leak-audit.md)
- [Test Gap From Impact Trace Playbook](cortex-test-gap-from-impact-trace.md)
- [Service Extraction Candidates Playbook](cortex-service-extraction-candidates.md)
- [Ownership Boundary Conflict Review Playbook](cortex-ownership-boundary-conflict-review.md)
- [Observability Readiness Review Playbook](cortex-observability-readiness-review.md)
- [Dead Code and Dead Contract Detection Playbook](cortex-dead-code-dead-contract-detection.md)
- [Change Blast Radius Budgeting Playbook](cortex-change-blast-radius-budgeting.md)
- [Golden Path Extraction Playbook](cortex-golden-path-extraction.md)
- [Cross-Service Migration Planner Playbook](cortex-cross-service-migration-planner.md)
- [Reverse Incident Trace Playbook](cortex-reverse-incident-trace.md)
- [Runtime Ownership Map Playbook](cortex-runtime-ownership-map.md)
- [Eventual Consistency Risk Review Playbook](cortex-eventual-consistency-risk-review.md)
- [Dependency Inversion Rescue Playbook](cortex-dependency-inversion-rescue.md)
- [Hidden Workflow Detector Playbook](cortex-hidden-workflow-detector.md)
- [Distributed Transaction Smell Review Playbook](cortex-distributed-transaction-smell-review.md)
- [Feature Flag Blast Radius Audit Playbook](cortex-feature-flag-blast-radius-audit.md)
- [Compatibility Envelope Builder Playbook](cortex-compatibility-envelope-builder.md)
- [Semantic Duplicate Detector Playbook](cortex-semantic-duplicate-detector.md)
- [Service Merge Candidate Finder Playbook](cortex-service-merge-candidate-finder.md)

## How to use playbooks

Each playbook is designed to be executed against a Cortex-analyzed repository.

1. Run `node cli/index.js analyze <repo> --out <repo>/.cortex --no-install --skip-repomix`.
2. Follow the playbook steps to extract context, run graph queries, and produce evidence artifacts.
3. Review the generated `*.md` and `*.json` outputs for architecture and service-level insights.
