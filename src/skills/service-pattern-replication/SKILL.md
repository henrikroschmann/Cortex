---
name: Service Pattern Replication
description: This playbook demonstrates how to create a new service by extracting the architecture and engineering intent from a proven reference service.
---

# Service Pattern Replication

Condensed Cortex skill converted from `docs/playbooks/cortex-service-pattern-replication.md`. Use this as LLM-invoked runtime guidance; keep the source playbook as the long-form worked example.

## When to Use
- service pattern replication
- Create a new service, using Service X as inspiration.
- create a new service from a reference service
- replicate service architecture patterns
- extract reusable service patterns
- service boundaries
- entrypoints
- handlers
- dto/contracts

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
cortex context "<task>" --graph <repoPath>/.cortex/graph --out <repoPath>/.cortex/context/service-pattern-replication.json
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
- `new-service-plan.md`
- `service-skeleton.patch`
- `contract-map.json`
- `test-plan.md`
- `architecture-delta.md`
- `service-pattern-replication.md` summarizing findings, assumptions, and recommended next actions.

## Structured Output Contract
- Expected schemas: `docs/schema/pattern-package.schema.json` followed by `docs/schema/service-blueprint.schema.json`.
- Preferred commands: `cortex pattern extract --source-service <serviceName> --out <repoPath>/.cortex/patterns/<serviceName>.json`, then `cortex service blueprint --name <newServiceName> --from-pattern <patternFile> --out <repoPath>/.cortex/blueprints/<newServiceName>.json`.
- Failure mode: stop at blueprint status `plan_only`; do not scaffold code when source pattern evidence is missing or low-confidence.

## LLM Guidance
- Treat Cortex graph artifacts, context packs, traces, proposals, and tests as evidence; label unsupported conclusions as assumptions.
- Prefer graph and context output over broad repository reads, and do not claim relationships that are not visible in code, generated artifacts, tests, schemas, or approved memory.
- Use the source playbook for detailed examples, but adapt paths, symbols, services, and verification commands to the target repository.
- Do not claim MCP server behavior for this workflow; Cortex invocation is currently through CLI commands and ESM library APIs.
