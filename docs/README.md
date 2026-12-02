# Cortex Documentation

Cortex is a repository intelligence generator evolving into a capability-oriented control plane for human-approved AI-assisted software engineering.

As of `@henrikroschmann/cortex` v0.1.6, the runtime is a Node.js CLI and ESM package that generates `.cortex/` repository artifacts, builds a resource graph, traces impact, produces capability-gated context packs, creates evidence-first proposal skeletons, executes bounded proposal verification plans, emits reviewer evidence packets, provides preview human-approved memory commands, and exposes preview MCP and context-budget metadata surfaces.

It is not yet a complete autonomous agent runtime, production MCP server, generated tool lifecycle, or production-grade policy enforcement system.

## Documentation Tiers

Cortex documentation is organized by stability and maturity. Choose the right tier for your needs:

| Tier | Status | Use Case | Link |
|------|--------|----------|------|
| **Current** | ✅ Shipped & Stable | Production-ready features | [Runtime overview](../README.md) |
| **Preview** | ✨ Experimental | New features, feedback welcome | [Hardening notes](superpowers-next-hardening.md) |
| **Target** | 🎯 Planned | Roadmap and architecture vision | [Browse →](./target/) |
| **Deprecated** | ⚠️ Phasing out | Legacy features with replacements | No separate published folder |

[Learn more about the tier system →](./TIERED_DOCS.md)

## Current Runtime

- Package: `@henrikroschmann/cortex`
- Version: `0.1.7` (research branch)
- Runtime target: check package.json and installed dependency requirements
- CLI binary: `cortex`

- [Hardening changes](superpowers-next-hardening.md)
- [Consolidated workflows](consolidated-workflows.md)

## Commands

| Command | Status | Purpose |
|---|---|---|
| `cortex analyze <repoPath>` | Implemented | Generate `.cortex` artifacts, signatures, facts, relations, graph, architecture summary, and manifest. |
| `cortex analyze <repoPath> --skip-repomix` | Implemented | Run analyzer smoke/offline mode with placeholder RepoMix artifacts. |
| `cortex analyze <repoPath> --tier "<task>"` | Implemented | Add heuristic context tier selection to analysis output. |
| `cortex trace-impact <symbol>` | Implemented | Traverse generated graph impact paths. |
| `cortex context "<task>"` | Implemented | Build a capability-gated context pack from a graph and capability token. |
| `cortex propose "<task>" --target <symbol>` | Partially implemented | Create an evidence-first proposal skeleton and optional proposal directory. |
| `cortex skills list/route/get` | Implemented | Route tasks to bundled Cortex skills and selected context tiers. |
| `cortex mcp` | Preview | Start the preview Cortex MCP server for agent integrations. |
| `cortex memory accept/reject/list` | Partially implemented | Preview human-approved memory acceptance, rejection, listing, and scoped context inclusion. |

## Generated Artifacts

`cortex analyze` writes the current artifact set under `.cortex/`:

- `repo-full.xml`
- `repo-compressed.xml`
- `repo_signatures_csharp.json`
- `repo_signatures_ts.json`
- `repo_signatures_all.json`
- `repo_facts.json`
- `repo_entrypoints.json`
- `repo_relations.json`
- `repo_index.json`
- `repo_architecture.md`
- `manifest.json`
- `graph/nodes.json`
- `graph/edges.json`
- `graph/indexes.json`
- `graph/manifest.json`

`cortex context` writes context packs and authorization audit logs. `cortex propose --out-dir` writes proposal request, context, evidence, verification, approval, proposed memory, review evidence, and verification result artifacts.

## Documentation Map

- [architecture](architecture/system-overview.md): staged target architecture and current implementation mapping.
- [decisions](decisions/ADR-0001-capability-oriented-agent-control-plane.md): ADRs with explicit implementation status.
- [doctrine](doctrine/principles.md): stable product principles and non-goals.
- [playbooks](playbooks/README.md): evidence-first workflows for humans and LLM-routed skills.
- [prompts](prompts/extractor.prompt.md): structured prompt contracts for target role separation.
- [schema](schema/README.md): runtime-used, target-only, draft, and historical schema labels.

## Capabilities

Capabilities are partially implemented. The current runtime validates capability tokens, denies context reads by default, excludes unauthorized graph nodes from context packs, records authorization audit entries, and blocks proposal generation when `trace_impact` or `propose_patch` authorization is missing.

Full enforcement across all tool calls, patch mutations, shell execution, generated tools, MCP operations, and durable policy is still target architecture.

## Playbooks

Playbooks are evidence-first workflows. A playbook may describe a target workflow before the runtime can execute it end to end. Each playbook must state required capabilities and current implementation status so users can tell what is CLI-supported today and what remains manual or planned.

Runtime-routable skill versions live under [../src/skills](../src/skills).

## Current Limitations

- MCP server integration is not a production runtime surface.
- Proposal generation produces skeletons and lifecycle files, not patches.
- Verification execution is preview-only and bounded by explicit command allowlists rather than a full sandboxed runtime.
- Memory is file-backed preview behavior gated by edited approval artifacts, not a hardened memory service.
- Tool generation is target architecture.
- Capability enforcement is meaningful for context and proposal operations, but not universal.
