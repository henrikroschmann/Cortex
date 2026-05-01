---
name: Hidden Workflow Detector
description: This playbook demonstrates how to discover implicit orchestration across services and hidden workflows that lack an explicit orchestrator.
---

# Hidden Workflow Detector

Condensed Cortex skill converted from `docs/playbooks/cortex-hidden-workflow-detector.md`. Use this as LLM-invoked runtime guidance; keep the source playbook as the long-form worked example.

## When to Use
- hidden workflow detector
- Are services accidentally forming a workflow without an explicit orchestrator?
- detect hidden workflows
- find implicit orchestrators
- analyze chained service calls
- bff calling service a, then b, then c
- service a emits event causing b, which calls c
- multiple services updating related state without a saga/process manager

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
cortex context "<task>" --graph <repoPath>/.cortex/graph --out <repoPath>/.cortex/context/hidden-workflow-detector.json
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
cortex memory list --memory <repoPath>/.cortex/memory
```

## Evidence Outputs
- `implicit-workflows.md`
- `missing-orchestrator-candidates.md`
- `failure-mode-analysis.md`
- `hidden-workflow-detector.md` summarizing findings, assumptions, and recommended next actions.

## LLM Guidance
- Treat Cortex graph artifacts, context packs, traces, proposals, and tests as evidence; label unsupported conclusions as assumptions.
- Prefer graph and context output over broad repository reads, and do not claim relationships that are not visible in code, generated artifacts, tests, schemas, or approved memory.
- Use the source playbook for detailed examples, but adapt paths, symbols, services, and verification commands to the target repository.
- Do not claim MCP server behavior for this workflow; Cortex invocation is currently through CLI commands and ESM library APIs.
