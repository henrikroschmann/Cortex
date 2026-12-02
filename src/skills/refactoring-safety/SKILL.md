---
name: refactoring-safety
description: This playbook shows how to use Cortex's impact tracing and evidence to safely refactor large codebases with confidence.
support:
  tier: supported-core
  workflowRole: refactoring-safety
  owner: cortex-maintainers
  lastReviewed: 2026-05-08
  staleAfterDays: 90
  evalSuiteIds:
    - supported-refactoring-safety
---

# Refactoring impact intelligence

## When to Use
- refactoring safety
- The task-service event publishing/subscription pattern needs consolidation or safer impact review before refactoring.
- refactor safely with impact traces
- prove a refactor is safe
- find all usages before refactoring

## Cortex Tool Workflow
Use the external engineering workflow (Superpowers planning, TDD and review when available) for the actual refactor. Cortex supplies direct/reverse impact and boundary analysis.

Run `cortex trace-impact <symbolId> --graph <repo>/.cortex/graph --direction both --strict`. Identify affected symbols, contracts, entrypoints, test gaps, weak or unresolved edges and ownership boundaries. Compare the planned scope with the trace. Verify unsupported dependencies by direct source search. Do not equate an empty trace with a safe refactor.

Use current graph-first analysis if refresh is required; do not auto-install tools. Context or proposal access must honor capability scope. Do not promote memory from a static trace or unverified outcome. Long-form historical examples remain in docs/playbooks, not runtime instructions.
