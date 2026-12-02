---
name: Bug Investigation
description: This playbook demonstrates how to use Cortex's graph walking and impact tracing to find root causes and scope bug fixes with precision.
---

# Bug investigation intelligence

## When to Use
- bug investigation
- Task completion notification is failing for 10% of tasks. The failure is silent-no error logging, and the task still marks complete. Some external systems aren't being notified.
- investigate a silent notification bug
- debug a failing workflow
- find root cause and blast radius
- trace backward from a symptom

## Cortex Tool Workflow
Use Superpowers systematic-debugging for reproduction, hypotheses and repair. Cortex contributes reverse impact tracing and scoped repository facts.

Trace from the failing symbol with `cortex trace-impact <symbolId> --graph <repo>/.cortex/graph --direction reverse --strict`. Record the symptom, impacted nodes, direction, confidence, coverage limitations and tests to investigate. A static dependency trace is not a root cause; use runtime evidence and the external debugging workflow to prove the hypothesis.

Use current graph-first analysis if refresh is required; do not auto-install tools. Context or proposal access must honor capability scope. Do not promote memory from a static trace or unverified outcome. Long-form historical examples remain in docs/playbooks, not runtime instructions.
