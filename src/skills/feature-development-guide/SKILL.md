---
name: feature-development
description: This playbook shows how to use Cortex for a complete feature request workflow- from request to implementation to verification to learned memory.
support:
  tier: supported-core
  workflowRole: implementation-planning
  owner: cortex-maintainers
  lastReviewed: 2026-05-08
  staleAfterDays: 90
  evalSuiteIds:
    - supported-feature-development-guide
---

# Feature planning intelligence

## When to Use
- feature development
- feature development guide
- Task completion should emit a standardi
- implement a feature with cortex evidence
- plan a feature using graph context
- build role based context for a feature

## Cortex Tool Workflow
Use Superpowers brainstorming and writing-plans for the engineering workflow. Cortex contributes the feature plan, exact repository context and impact evidence only.

For a concrete target, use `cortex feature plan <task> --target <symbolId> --graph <repo>/.cortex/graph --out <repo>/.cortex/feature-plan.json`. Cross-check contracts, tests and affected resources against source. Mark unknown contracts or tests explicitly; do not generate implementation or verification policy from unsupported graph edges. Output the feature-plan schema and evidence references to the external planner.

Use current graph-first analysis if refresh is required; do not auto-install tools. Context or proposal access must honor capability scope. Do not promote memory from a static trace or unverified outcome. Long-form historical examples remain in docs/playbooks, not runtime instructions.
