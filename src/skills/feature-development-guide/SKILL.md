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

# Feature Development

Condensed Cortex skill converted from `docs/playbooks/cortex-feature-development-guide.md`. Use this as LLM-invoked runtime guidance; keep the source playbook as the long-form worked example.

## When to Use
- feature development
- feature development guide
- Task completion should emit a standardi
- implement a feature with cortex evidence
- plan a feature using graph context
- build role based context for a feature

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
cortex context "<task>" --graph <repoPath>/.cortex/graph --out <repoPath>/.cortex/context/feature-development-guide.json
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
- `feature-development-guide.md` summarizing findings, assumptions, and recommended next actions.

## Structured Output Contract
- Expected schema: `docs/schema/feature-plan.schema.json`.
- Preferred command: `cortex feature plan "<task>" --target <symbolId> --graph <repoPath>/.cortex/graph --out <repoPath>/.cortex/feature-plan.json`.
- Required evidence: graph nodes/edges, impact trace entries, or explicitly labeled assumptions for every affected file, contract, event, and verification item.
- Failure mode: if affected contracts or tests cannot be inferred, mark them as `unknown` in the plan instead of omitting them.

## LLM Guidance
- Treat Cortex graph artifacts, context packs, traces, proposals, and tests as evidence; label unsupported conclusions as assumptions.
- Prefer graph and context output over broad repository reads, and do not claim relationships that are not visible in code, generated artifacts, tests, schemas, or approved memory.
- Use the source playbook for detailed examples, but adapt paths, symbols, services, and verification commands to the target repository.
- Do not claim MCP server behavior for this workflow; Cortex invocation is currently through CLI commands and ESM library APIs.
