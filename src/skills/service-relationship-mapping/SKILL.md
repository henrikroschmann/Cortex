---
name: Service Relationship Mapping
description: This playbook demonstrates how to map cross-service dependencies using the unified repo graph.
support:
  tier: supported-core
  workflowRole: service-relationship-mapping
  owner: cortex-maintainers
  lastReviewed: 2026-05-08
  staleAfterDays: 90
  evalSuiteIds:
    - supported-service-relationship-mapping
---

# Service Relationship Mapping

Condensed Cortex skill converted from `docs/playbooks/cortex-service-relationship-mapping.md`. Use this as LLM-invoked runtime guidance; keep the source playbook as the long-form worked example.

## When to Use
- service relationship mapping
- Show how Service A and Service B are related over events or HTTP.
- map service relationships
- show how services are related
- analyze cross-service dependencies
- find http event contract coupling
- http calls
- event publishes
- event subscribes
- shared contracts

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
cortex context "<task>" --graph <repoPath>/.cortex/graph --out <repoPath>/.cortex/context/service-relationship-mapping.json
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
- `relationship-map.md`
- `service-relation-graph.json`
- `mermaid-sequence.md`
- `risk-summary.md`
- `service-relationship-mapping.md` summarizing findings, assumptions, and recommended next actions.

## Structured Output Contract
- Expected graph evidence: `api-endpoint`, `http-calls`, `event`, `publishes`, `subscribes`, `data-entity`, and `depends-on-external` nodes or edges when present.
- Required behavior: relationship maps must separate typed extractor evidence from lower-confidence import/name evidence.
- Failure mode: report `unknown relationship` when no typed edge or trace path supports a claimed service dependency.

## LLM Guidance
- Treat Cortex graph artifacts, context packs, traces, proposals, and tests as evidence; label unsupported conclusions as assumptions.
- Prefer graph and context output over broad repository reads, and do not claim relationships that are not visible in code, generated artifacts, tests, schemas, or approved memory.
- Use the source playbook for detailed examples, but adapt paths, symbols, services, and verification commands to the target repository.
- Do not claim MCP server behavior for this workflow; Cortex invocation is currently through CLI commands and ESM library APIs.
