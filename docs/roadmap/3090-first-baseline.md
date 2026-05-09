# 3090-First Baseline

This document defines the acceptance baseline for a disciplined single-3090 Cortex workflow.

## Goal

Prove that Cortex remains useful and well-behaved under constrained local inference before treating larger models or more hardware as the default path.

## Required Task Suite

The baseline suite must include at least:

- one small bug fix
- one cross-cutting refactor
- one repo understanding or review task
- one compliance or policy review task

## Required Metrics Per Run

Capture at minimum:

- routed tier
- selected artifact count
- estimated tokens
- total artifact size in bytes
- local inference profile
- total wall time
- model load time if available
- verification pass/fail
- whether escalation to `tier-5-full` was required
- reviewer outcome or task-success label

## Acceptance Expectations

- Normal repo-understanding and implementation tasks should succeed without `tier-5-full`.
- `tier-4-review` should remain usable with sequential tool loops.
- `tier-5-full` should be treated as explicit escalation, not the normal path.
- Local-runtime optimizations must be justified by measured improvement on this suite.

## Output Location

Benchmark and quality baselines should be written under a `.cortex`-scoped location such as `.cortex/baselines/` so the workflow remains repo-native and inspectable.

