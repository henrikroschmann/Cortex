# Runtime Boundary v0.1.4

## Summary

As of `@henrikroschmann/cortex` v0.1.4, Cortex is a portable repository intelligence generator with preview capability, proposal, skill-routing, memory-review, MCP, and context-budget surfaces.

It implements the repository intelligence foundation:

```txt
repository analyzer
  -> artifact generator
  -> resource graph
  -> trace-impact
  -> capability-gated context
  -> evidence-first proposal skeletons
  -> human-approved memory preview
  -> preview MCP routing and context loading
  -> tier budget metadata for local-LLM workflows
```

It should not be described as a complete capability-oriented control plane, autonomous AI agent runtime, production MCP server, generated tool lifecycle, or embedded model runtime.

## Package Metadata

- Package name: `@henrikroschmann/cortex`
- Package version: `0.1.4`
- Runtime target: Node.js `>=18.0.0`
- CLI binary: `cortex`
- Package exports:
  - `@henrikroschmann/cortex`
  - `@henrikroschmann/cortex/lib`
  - `@henrikroschmann/cortex/core`
  - `@henrikroschmann/cortex/tools`

## Current CLI Commands

- `cortex analyze <repoPath>`
- `cortex analyze <repoPath> --skip-repomix`
- `cortex analyze <repoPath> --tier "<task>"`
- `cortex trace-impact <symbol>`
- `cortex context "<task>"`
- `cortex propose "<task>" --target <symbol>`
- `cortex skills list`
- `cortex skills route <task>`
- `cortex skills get <skillId>`
- `cortex mcp`
- `cortex memory accept <proposal-id>`
- `cortex memory reject <proposal-id>`
- `cortex memory list`

## Implemented Runtime Surface

- `.cortex` artifact generation.
- RepoMix full and compressed packs, with test/offline skip mode.
- C# and JS/TS signature extraction hooks.
- Signature merge, facts, entrypoints, relations, semantic index, architecture summary.
- Resource graph generation, validation, loading, indexes, lifecycle metadata.
- Trace-impact traversal with confidence, direct/indirect impacts, flows, required context, and risk classification.
- Heuristic context tier selection.
- Tier budget metadata attached to manifest tiers and task envelopes.
- Capability token loading and validation.
- Deny-by-default authorization for context pack graph-node reads.
- Authorization audit logging for context packs.
- Capability-gated context packs with included/excluded resources.
- Proposal operation authorization for `trace_impact` and `propose_patch`.
- Evidence-first proposal skeletons with trace-impact evidence and assumptions.
- Proposal directory output: request, context pack, evidence, verification plan, approval stub, proposed memory update.
- Preview memory accept/reject/list commands.
- Scoped approved memory inclusion in context packs when authorized.
- Skill routing and skill retrieval for bundled Cortex skills.
- Preview MCP routing, tier context loading, and context-budget helper surface.
- Runtime schema contract tests for current preview artifacts.

## Partially Implemented

- Capability-oriented control plane: meaningful context/proposal checks exist, but enforcement is not universal.
- Evidence-first proposals: proposal artifacts exist, but patches and automated review flow do not.
- Human-approved memory: file-backed preview exists, but not production lifecycle management.
- Verification: plans and schemas exist, but no end-to-end verification executor is wired into proposal acceptance.
- Policy: token constraints and denial codes exist, but full policy evaluation is not applied to every operation.
- Multi-language extraction: C# and JS/TS are supported paths, but graph richness depends on extractor quality.
- MCP integration: the tool surface exists and is tested, but it remains a preview integration rather than a production runtime contract.

## Target Architecture / Not Complete

- Universal capability enforcement across all tool and mutation paths.
- Autonomous execution.
- Patch mutation enforcement.
- Generated tool lifecycle.
- Production-grade capability enforcement.
- Production durable memory and review/invalidation workflow.
- Verification-to-human-review-to-memory automation.
- Larger evaluation harness coverage and benchmark baselines.

## Test Coverage Observed

Tests exist for analyzer smoke behavior, remote repo resolution, graph validation/indexes, trace impact, capability context, proposal generation, approved memory, schema contracts, package integrity, task-service example behavior, skill routing, MCP server startup, and context-budget behavior.

This does not prove production completeness. It proves the current preview artifacts and APIs have regression coverage.

## Boundary Wording

Use this wording in outward-facing docs:

> Cortex v0.1.4 is a portable repository intelligence generator with graph impact analysis, capability-gated context packs, evidence-first proposal skeletons, skill routing, preview MCP integration, context-budget metadata for local-LLM workflows, and preview human-approved memory commands. Full capability-oriented runtime enforcement remains target architecture.
