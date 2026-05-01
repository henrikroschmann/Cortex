---
name: Dead Code and Dead Contract Detection
description: This playbook demonstrates how to identify safely removable code, contracts, and event fields using graph analysis, references, and test signals.
---

# Dead Code and Dead Contract Detection

Condensed Cortex skill converted from `docs/playbooks/cortex-dead-code-dead-contract-detection.md`. Use this as LLM-invoked runtime guidance; keep the source playbook as the long-form worked example.

## When to Use
- dead code and dead contract detection
- dead code dead contract detection
- What can we safely remove?
- detect dead code and dead contracts
- score removal confidence
- plan safe delete verification
- symbol references
- event consumers
- http callers
- config references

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
cortex context "<task>" --graph <repoPath>/.cortex/graph --out <repoPath>/.cortex/context/dead-code-dead-contract-detection.json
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
- `removal-candidates.md`
- `confidence-levels.json`
- `required-verification.md`
- `safe-delete-proposal.patch`
- `dead-code-dead-contract-detection.md` summarizing findings, assumptions, and recommended next actions.

## LLM Guidance
- Treat Cortex graph artifacts, context packs, traces, proposals, and tests as evidence; label unsupported conclusions as assumptions.
- Prefer graph and context output over broad repository reads, and do not claim relationships that are not visible in code, generated artifacts, tests, schemas, or approved memory.
- Use the source playbook for detailed examples, but adapt paths, symbols, services, and verification commands to the target repository.
- Do not claim MCP server behavior for this workflow; Cortex invocation is currently through CLI commands and ESM library APIs.
