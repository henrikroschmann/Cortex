---
name: architecture-review
description: This playbook demonstrates how to use Cortex's relations, entrypoints, and semantic indexing to review and understand system architecture.
support:
  tier: supported-core
  workflowRole: architecture-review
  owner: cortex-maintainers
  lastReviewed: 2026-05-08
  staleAfterDays: 90
  evalSuiteIds:
    - supported-architecture-review
---

# Architecture graph intelligence

## When to Use
- architecture review
- You're onboarding a new team to a codebase. You need to understand:
- review repository architecture
- analyze module cohesion
- produce an architecture improvement plan

## Cortex Tool Workflow
Use the external review workflow for review procedure and acceptance. Cortex contributes architectural facts, graph relations, entrypoints, ownership and compliance evidence.

Inspect graph/manifest freshness, relevant architecture facts and entrypoints; trace concrete boundaries with `cortex trace-impact <symbolId> --graph <repo>/.cortex/graph --direction both --strict`. Report observed boundary violations with file/symbol evidence; label inferred or unknown relationships. Use ADR/NFR checks where applicable. Return prioritized graph findings and missing evidence, not a second implementation plan.

Use current graph-first analysis if refresh is required; do not auto-install tools. Context or proposal access must honor capability scope. Do not promote memory from a static trace or unverified outcome. Long-form historical examples remain in docs/playbooks, not runtime instructions.
