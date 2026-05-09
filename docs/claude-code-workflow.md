# Cortex + Claude Code Workflow

This document defines the recommended Cortex workflow for Claude Code.

## Goal

Use Cortex as the repository intelligence and workflow-control layer while Claude Code remains the acting coding agent. Claude Code should not bypass Cortex by reading raw full-pack artifacts unless the task explicitly requires full-source escalation.

## Baseline Loop

1. Run `analyze_repo` or `cortex analyze` so `.cortex/` artifacts are fresh.
2. Call `route_task` with the user request.
3. Inspect the returned tier, `budget`, `budgetWarnings`, and `escalationGuidance`.
4. Optionally call `get_context_budget` if the task needs a machine-readable safety check before loading artifacts.
5. Call `load_context` for direct tier loading, or `get_skill_with_context` when Cortex suggests a skill.
6. Execute file reads, edits, tests, and verification in Claude Code's runtime.
7. Use session, proposal, compliance, and verification tools when the task requires tracked execution or approval gates.
8. Return a reviewer-friendly evidence summary with intent, file scope, selected tier, verification results, and risk notes.

## 3090-Safe Defaults

- Prefer `tier-1-orient`, `tier-2-navigate`, and `tier-3-implement` as the default operating path.
- Treat `tier-4-review` as allowed but expensive for local-LLM workflows because it includes compressed RepoMix.
- Treat `tier-5-full` as explicit escalation only.
- Prefer sequential tool loops over parallel long-context reasoning when local inference is the bottleneck.
- Use `get_context_budget` before escalating to `tier-4-review` or `tier-5-full` in latency-sensitive workflows.

## When to Escalate

- Stay on `tier-3-implement` for normal feature, bug-fix, and refactor tasks.
- Escalate to `tier-4-review` for audit/review tasks that genuinely need compressed full-repo context.
- Escalate to `tier-5-full` only for explicit cross-cutting, dependency-wide, or full-source investigations where lower tiers are insufficient.

## Tools Claude Code Should Rely On

- `analyze_repo`
- `route_task`
- `get_context_budget`
- `load_context`
- `get_skill_with_context`
- session, proposal, compliance, graph, and verification tools as needed

## Non-Goals

- Cortex is not the model runtime.
- Claude Code should not assume a specific local model or hardware target.
- Claude Code should not treat `repo-full.xml` as the default context source.
