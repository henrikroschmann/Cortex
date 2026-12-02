# Cortex

Repo-native AI engineering control plane that produces a standard `.cortex/` folder for any repository.

Run it once against a repo and any compatible AI agent gains structured repo context. `cortex` does not embed an LLM runtime. It provides analyzer artifacts, graph impact utilities, capability-gated context packs, evidence-first proposal lifecycle artifacts, patch validation, evaluation harnesses, human-approved memory preview commands, and tier budget metadata for constrained local inference workflows.

## Current Boundary

Cortex v0.1.6 adds verification hardening to the existing preview runtime surface: bounded proposal verification execution, durable `verification-result.json` artifacts, generated `review-evidence.json` packets, richer proposal status summaries, and tighter MCP/session visibility into verification state.

It is not yet a complete autonomous development runtime. Full tool invocation enforcement, patch generation/application, generated tool activation, signed review identity, PR merge gates, and production MCP server integration remain target architecture.

## How It Works

```text
cortex analyze /path/to/repo --out /path/to/repo/.cortex
```

The analysis pipeline writes these artifacts:

| Artifact | Description | Approx. tokens |
|----------|-------------|----------------|
| `repo-full.xml` | Complete packed source (RepoMix) | 200k-1M |
| `repo-compressed.xml` | Packed source, comments stripped | 50k-200k |
| `repo_signatures_csharp.json` | Roslyn-extracted types and public methods | 10k-50k |
| `repo_signatures_ts.json` | Unified JS/JSX/TS/TSX signatures, imports, exports, components, hooks, and entrypoint signals | 5k-40k |
| `repo_signatures_all.json` | Merged C# + JS/TS signatures | 15k-90k |
| `repo_facts.json` | Grounded repo facts with provenance and confidence | 3k-20k |
| `repo_entrypoints.json` | Likely entrypoints, route roots, handlers, and pages | 1k-8k |
| `repo_relations.json` | Import and lightweight dependency relations | 2k-15k |
| `repo_index.json` | Semantic index: file -> tag list | 2k-12k |
| `repo_architecture.md` | Grounded, concise architecture summary | 300-1k |
| `graph/facts.json` | Normalized architecture facts v2 used by graph, compliance, feature planning, and blueprints | 2k-25k |
| `manifest.json` | Git commit, artifact paths, sizes, context tiers | ~200 |

Agents consume these artifacts in tiers:

```text
tier-1-orient    -> manifest + architecture + entrypoints
tier-2-navigate  -> + facts + semantic index
tier-3-implement -> + relations + merged signatures
tier-4-review    -> + compressed repomix when generated
tier-5-full      -> + full repomix when generated
```

`src/tools/context-select` uses the same tiering heuristics as the CLI wrappers.

These tiers are logical bundles, not the default load shape for every runtime. On constrained local inference, `tier-3-implement`, `tier-4-review`, and `tier-5-full` normally route through budgeted repo-map slices, while the static review/full bundles remain explicit escalation paths.

## Installation

```bash
npm install
dotnet build src/tools/ast-csharp
```

Analysis is graph-first by default. To generate complete or compressed source packs, explicitly pass `--repomix` with a locally installed RepoMix executable. `--install-tools` explicitly permits installation; `--no-install` overrides it. No implicit `npx` downloads are used for RepoMix. Explicit remote repository analysis can still use the network.

## CLI

Analyze a local repo:

```bash
cortex analyze /path/to/repo --out /path/to/repo/.cortex
```

Graph-first analysis (also available explicitly for smoke tests and offline CI):

```bash
cortex analyze test/fixtures/simple-ts --out /tmp/cortex-smoke --no-install --skip-repomix
```

Analyze a remote repo:

```bash
cortex analyze https://github.com/nexus/my-service.git --out ./output
```

Build a capability-gated context pack:

```bash
cortex context "add tracing to service" \
  --graph .cortex/graph \
  --capability cap.json \
  --out .cortex/context/ctx.json
```

Create an evidence-first proposal skeleton:

```bash
cortex propose "add tracing to service" --target <graph-symbol-id>
```

Create reviewable proposal lifecycle artifacts:

```bash
cortex propose "add tracing to service" \
  --target <graph-symbol-id> \
  --graph .cortex/graph \
  --capability cap.json \
  --out-dir .cortex/proposals
```

Review, verify, approve, and persist proposed memory through the lifecycle gates:

```bash
cortex proposal approve-scope <proposal-id> --proposals .cortex/proposals
cortex proposal verify <proposal-id> --proposals .cortex/proposals --capability cap.json
cortex proposal approve-plan <proposal-id> --proposals .cortex/proposals
cortex memory accept <proposal-id> --proposals .cortex/proposals --memory .cortex/memory --capability cap.json
cortex memory reject <proposal-id> --proposals .cortex/proposals --memory .cortex/memory --capability cap.json
cortex memory list --memory .cortex/memory
cortex memory review --memory .cortex/memory
cortex memory refresh --graph .cortex/graph --memory .cortex/memory
```

Route an LLM prompt to the most relevant Cortex skill and retrieve its condensed workflow:

```bash
cortex skills list
cortex skills route "map service relationships" --repo . --mode plan
cortex skills get service-relationship-mapping --task "map service relationships" --repo . --mode plan
```

`cortex skills list` now exposes per-skill support metadata. `cortex skills route` and `cortex skills get` return additive `routingMetadata` so callers can inspect the selected skill, support tier, stale-state, selected context strategy, and escalation path without scraping free-form text.

Report current runtime capabilities:

```bash
cortex capabilities
```

Run preview ADR/NFR compliance and feature planning:

```bash
cortex compliance check --repo . --adr docs/decisions
cortex feature plan "add reminder notifications" --target <graph-symbol-id>
```

Validate a patch supplied by a human or agent before Cortex owns patch generation:

```bash
cortex patch validate --proposal <proposal-id> --diff patch.diff --capability cap.json
```

Extract a pattern and create a plan-only service blueprint:

```bash
cortex pattern extract --source-service WorkItemService --out .cortex/patterns/work-item-service.json
cortex service blueprint --name ReminderService --from-pattern .cortex/patterns/work-item-service.json
```

Run a golden evaluation suite:

```bash
cortex eval run --suite .cortex/eval/suite --out .cortex/eval/results.json
```

The first runnable Layer 1 proof benchmark is TS-only and lives under `test/fixtures/eval-proof-ts/suite`. It exercises `architecture-aware implementation planning`, runs the proof path with RepoMix skipped, and writes both the JSON result and a sibling `scorecard.md`.

The harness also supports a reviewed `supported-core` skill set. Scorecards report per-skill pass/fail, stale/not-stale, selected context strategy, and normalized `outcome_status` values so maintainers can see when a skill has drifted or dropped out of the latest benchmark run.

`route_task`, `load_context`, and `get_context_budget` now surface explicit downgrade and escalation guidance alongside the selected context strategy. MCP workflow packets also carry the same `routingMetadata` contract so local-runtime workflows can stay on repo-map-first slices by default.

## Runtime Capability Status

| Status | Capabilities |
|---|---|
| Implemented | repository analysis, graph impact analysis, capability-gated context packs |
| Preview | architecture facts v2, lifecycle-gated proposal verification, patch validation, human-approved memory refresh, detector-backed compliance, feature planning, pattern extraction, service blueprints, evaluation harness |
| Target architecture | production MCP runtime, autonomous patch generation/apply, full shell/tool enforcement, generated tool lifecycle, signed team approval systems |

## Example Workflow

Use the task service example to run the full preview workflow end to end:

- Example project: [examples/task-service](examples/task-service)
- Playbook: [docs/playbooks/cortex-v0.1.1-preview.md](docs/playbooks/cortex-v0.1.1-preview.md)
- Full playbook collection: [docs/playbooks/README.md](docs/playbooks/README.md)
- Runtime skills: [src/skills](src/skills)

Trace impact from a known graph symbol:

```bash
cortex trace-impact <graph-symbol-id> --graph .cortex/graph
```

Select the minimum context tier for a task:

```bash
node src/tools/context-select/index.js \
  --manifest /path/to/repo/.cortex/manifest.json \
  --task "scaffold a new NATS consumer"
```

Use in CI:

```bash
npm run ci
```

Run tests:

```bash
npm test
```

## MCP Server

Cortex provides a preview MCP (Model Context Protocol) server for integration with agents like Claude Code, Cline, Claude Desktop, and Roo Code.

The same MCP surface is suitable for external coding-agent workflows. Stable routing defaults live in [docs/current/README.md](docs/current/README.md), and preview MCP setup plus tool groups live in [docs/preview/README.md](docs/preview/README.md).

Start the server:

```bash
cortex mcp
```

Or run it directly from source:

```bash
node src/mcp-server/index.js
```

See [docs/preview/README.md](docs/preview/README.md) for configuration examples and preview tool details.

For local-runtime and benchmark guidance, see:

- [docs/research/local-llm-gateway-contract.md](docs/research/local-llm-gateway-contract.md)
- [docs/roadmap/3090-first-baseline.md](docs/roadmap/3090-first-baseline.md)
- [docs/review-evidence-packet.md](docs/review-evidence-packet.md)

## C# extractor publish modes

`src/tools/ast-csharp/RepoAst.CSharp.csproj` currently targets `net10.0`.

- Use self-contained publish when distributing standalone executables (no .NET runtime required on target machine).
- Use framework-dependent publish when consuming the tool as a DLL/NuGet-style dependency under a managed runtime.

This repo also includes a build helper that publishes a self-contained C# analyzer into `src/tools/ast-csharp/publish/{rid}` and embeds it into the npm package.

```bash
npm run build:csharp
npm run build
```

When you package the repository, `npm pack` will now run the build helper automatically via `prepack`.

Examples:

```bash
# Standalone executable distribution
dotnet publish src/tools/ast-csharp/RepoAst.CSharp.csproj -c Release -f net10.0 -r win-x64 --self-contained true

# DLL / host-managed runtime distribution
dotnet publish src/tools/ast-csharp/RepoAst.CSharp.csproj -c Release -f net10.0 --self-contained false
```

## Notes

- Repo-specific conventions belong in skills, not in the analyzer.
- `cortex` stays stateless and portable: it reads repos and produces artifacts.
- The external MCP-capable agent owns reasoning, code generation, and file edits.
