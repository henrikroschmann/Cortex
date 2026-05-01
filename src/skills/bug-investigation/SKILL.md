---
name: Bug Investigation
description: This playbook demonstrates how to use Cortex's graph walking and impact tracing to find root causes and scope bug fixes with precision.
---

# Bug Investigation

Condensed Cortex skill converted from `docs/playbooks/cortex-bug-investigation.md`. Use this as LLM-invoked runtime guidance; keep the source playbook as the long-form worked example.

## When to Use
- bug investigation
- Task completion notification is failing for 10% of tasks. The failure is silent-no error logging, and the task still marks complete. Some external systems aren't being notified.
- investigate a silent notification bug
- debug a failing workflow
- find root cause and blast radius
- trace backward from a symptom

## Inputs
- User task, desired outcome, and whether the expected output is a plan, diagnosis, implementation proposal, or review.
- Repository path to analyze and the Cortex output directory, normally `<repoPath>/.cortex`.
- Target symbol, service, contract, event, owner, or boundary when the user names one.
- Capability token path when context or proposal generation must be permission-gated.
- Existing approved memory directory when prior human-approved patterns should influence the result.

## Cortex Tool Workflow
1. Build or refresh graph artifacts before reasoning from repository structure.

```bash
cortex analyze <repoPath> --out <repoPath>/.cortex --no-install --skip-repomix
```

2. Route the prompt and load scoped context for the selected task.

```bash
cortex skills route "<task>" --repo <repoPath> --mode plan
cortex context "<task>" --graph <repoPath>/.cortex/graph --out <repoPath>/.cortex/context/bug-investigation.json
```

3. When the task has a concrete target, trace impact before producing recommendations.

```bash
cortex trace-impact "<symbolId>" --graph <repoPath>/.cortex/graph --direction both --max-depth 4
```

4. If the workflow leads to a code, architecture, contract, policy, or test change, create an evidence-first proposal.

```bash
cortex propose "<task>" --target "<symbolId>" --graph <repoPath>/.cortex/graph --out-dir <repoPath>/.cortex/proposals
```

5. Check or update approved memory only after the human approval flow requires it.

```bash
cortex memory accept <proposalId> --proposals <repoPath>/.cortex/proposals --memory <repoPath>/.cortex/memory
```

## Evidence Outputs
- `context pack JSON`
- `impact trace JSON`
- `evidence-first Markdown report`
- `proposal skeleton when changes are needed`
- `bug-investigation.md` summarizing findings, assumptions, and recommended next actions.

## Structured Output Contract
- Expected schema: `docs/schema/verification-plan.schema.json` for the repair verification plan.
- Required evidence: symptom, suspected impacted nodes, trace direction, confidence, and at least one verification command or explicit blocker.
- Failure mode: if runtime logs, traces, or repro data are missing, label root-cause claims as hypotheses.

## LLM Guidance
- Treat Cortex graph artifacts, context packs, traces, proposals, and tests as evidence; label unsupported conclusions as assumptions.
- Prefer graph and context output over broad repository reads, and do not claim relationships that are not visible in code, generated artifacts, tests, schemas, or approved memory.
- Use the source playbook for detailed examples, but adapt paths, symbols, services, and verification commands to the target repository.
- Do not claim MCP server behavior for this workflow; Cortex invocation is currently through CLI commands and ESM library APIs.
