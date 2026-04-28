 di# Agent Brain

Portable repo analyzer that produces a standard `.cortex/` folder for any repository.

Run it once against a repo and any compatible AI agent gains structured repo context plus a reusable skill library. `cortex` does not embed an LLM runtime. It provides context, routing, and execution briefs over CLI and MCP so an external MCP-capable agent can do the reasoning and edits.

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
| `manifest.json` | Git commit, artifact paths, sizes, context tiers | ~200 |

Agents consume these artifacts in tiers:

```text
tier-1-orient    -> manifest + architecture + entrypoints
tier-2-navigate  -> + facts + semantic index
tier-3-implement -> + relations + merged signatures
tier-4-review    -> + compressed repomix
tier-5-full      -> + full repomix
```

`tools/context-select` uses the same tiering heuristics as the MCP server and CLI wrappers.

## Installation

```bash
npm install
dotnet build tools/ast-csharp
```

If `repomix` is not already installed, `cortex analyze` falls back to `npx --yes repomix` and downloads it on demand as part of the workflow.

## CLI

Analyze a local repo:

```bash
cortex analyze /path/to/repo --out /path/to/repo/.cortex
```

Analyze a remote repo:

```bash
cortex analyze https://github.com/nexus/my-service.git --out ./output
```

Create a planning brief for the current repo:

```bash
cortex plan "add tracing to service"
```

Create an execution brief for the current repo:

```bash
cortex run "add tracing to service"
```

Create a diagnostic and execution brief for an issue:

```bash
cortex fix "retry logic fails on timeout"
```

Select the minimum context tier for a task:

```bash
node tools/context-select/index.js \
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

### CLI orchestration flow

```mermaid
sequenceDiagram
    participant User
    participant CLI as cortex CLI
    participant Core as Shared Orchestrator
    participant Repo as Repo/.cortex
    participant Skill as Skill Loader

    User->>CLI: plan|run|fix <task>
    CLI->>Core: buildTaskEnvelope(task, repoPath, mode)
    Core->>Repo: check manifest freshness
    alt stale or missing
        Core->>CLI: invoke analyze flow
        CLI->>Repo: regenerate .cortex artifacts
    end
    Core->>Repo: load manifest tier metadata
    Core->>Skill: match best skill
    Core-->>CLI: taskEnvelope
    CLI->>Core: getSkillWithContext(...)
    Core->>Repo: load selected tier artifacts
    Core-->>CLI: execution brief + context
    CLI-->>User: JSON payload + humanSummary
```

## Skills

Skills live in `skills/`. Each skill is a folder containing `SKILL.md` with frontmatter plus task guidance. Agents can list skills cheaply, then load the full skill only when it matches the task.

Current bundled skills include:

- `analyze-repo-patterns`
- `update-repo-documentation`

Each skill declares the expected context budget so the external agent can stay on the cheapest viable artifact tier.

`run` and `fix` also attach `update-repo-documentation` as a supplemental skill so the target repository documentation phase has explicit guidance rather than only a generic instruction.

### Example: analyze and replicate a service pattern

```text
1. route_task("analyze repository patterns and create replication blueprint for another domain", "/path/to/my-service", "run")
    -> returns suggestedSkill: analyze-repo-patterns and selected context tier

2. get_skill_with_context("analyze-repo-patterns", "analyze repository patterns and create replication blueprint for another domain", "/path/to/my-service", "run")
    -> returns workflow guidance plus context artifacts to produce:
        - docs/analysis/repo-pattern-analysis-{service-name}-{date}.md
        - docs/analysis/replication-blueprint-{target-domain}-{date}.md
```

### Example: CLI planning and execution for service replication

```bash
# Planning brief (selects tier and suggested skill)
cortex plan "analyze repository patterns and create replication blueprint for another domain"

# Execution brief with mode-specific workflow
cortex run "analyze repository patterns and create replication blueprint for another domain"
```

When routing matches `analyze-repo-patterns`, use the returned guidance to produce:
- `docs/analysis/repo-pattern-analysis-{service-name}-{date}.md`
- `docs/analysis/replication-blueprint-{target-domain}-{date}.md`

### Prompt cookbook: reliably route to `analyze-repo-patterns`

Use phrasings like these when calling `plan`, `run`, or `route_task`:

- "Analyze repository architecture and extract implementation patterns for reuse"
- "Create a replication blueprint to build the same service in another domain"
- "Inventory API, application, data, and UI patterns and mark best practices"
- "Assess this repo structure and produce a phased plan to replicate it"

Avoid prompts like these if your intent is architecture replication (they often route to other skills):

- "lookup migration pattern for webforms page" (routes to migration lookup)
- "convert page/domain from webforms or aurelia" (routes to migration conversion)
- "update repo documentation" (routes to documentation skill)

## MCP Server

`cortex` ships an [MCP](https://modelcontextprotocol.io/) stdio server so any MCP-capable agent can use the analysis pipeline and skills as structured tools.

VS Code registration is already present in `.vscode/mcp.json`.

Start the server manually:

```bash
node mcp-server/index.js
# or
npm run mcp
```

### Tools

| Tool | Description |
|------|-------------|
| `route_task` | Smart entry point. Ensures `.cortex` is fresh, picks a context tier, and suggests the best skill. With `mode=plan|run|fix`, returns a structured task envelope. |
| `analyze_repo` | Runs the full analysis pipeline and writes `.cortex/` artifacts. |
| `load_context` | Loads artifact contents for a requested tier. |
| `list_skills` | Lists available skills from frontmatter. |
| `get_skill_with_context` | Returns full skill guidance plus the selected context. With `mode`, also returns mode-specific execution instructions and fix diagnostics when relevant. |

### Typical agent flow

```text
1. route_task("add sumologic identity tags", "/path/to/my-service", "run")
   -> returns tier, artifacts, suggested skill, intent summary, and next tool

2. get_skill_with_context("add-sumologic-observability", "add sumologic identity tags", "/path/to/my-service", "run")
   -> returns the skill, selected artifacts, context payload, and mode-specific instructions

3. The external MCP agent performs reasoning and file edits in its own runtime
```

### MCP handoff flow

```mermaid
sequenceDiagram
    participant Agent as MCP Client Agent
    participant Server as cortex MCP Server
    participant Core as Shared Orchestrator
    participant Repo as Repo/.cortex

    Agent->>Server: route_task(task, repoPath, "run")
    Server->>Core: routeTask(...)
    Core->>Repo: ensure fresh artifacts
    Core-->>Server: taskEnvelope
    Server-->>Agent: taskEnvelope JSON

    Agent->>Server: get_skill_with_context(skillName, task, repoPath, "run")
    Server->>Core: getSkillWithContext(...)
    Core->>Repo: load effective tier artifacts
    Core-->>Server: skill + context + modeInstructions
    Server-->>Agent: execution brief

    Note over Agent: External agent performs reasoning,<br/>code generation, edits, and validation
```

Validate with MCP Inspector:

```bash
npx @modelcontextprotocol/inspector node mcp-server/index.js
```

### Experimental: SQLite session history (Phase 2)

`cortex` now includes an optional repo-local history store inspired by the `context-mode` session model.

- DB path: `.cortex/history.db`
- Retention: rolling 30 days (default)
- Status: session lifecycle logging is enabled for workflow actions, approvals, verification, memory additions, and context artifact access. Retrieval tools are added in later phases.

SQLite history is enabled by default for MCP runs.

Disable it explicitly if needed:

```bash
# macOS / Linux
AGENT_BRAIN_HISTORY_ENABLED=false node mcp-server/index.js

# Windows PowerShell
$env:AGENT_BRAIN_HISTORY_ENABLED="false"; node mcp-server/index.js
```

Notes:

- If `better-sqlite3` is unavailable, MCP starts normally and logs a non-fatal history-disabled message to stderr.
- File-based session state, events, and memory under `.cortex/sessions` remain the fallback persistence path.
- Session files under `.cortex/sessions` remain the source of truth for workflow state, while `history.db` now captures queryable SQLite history for the same session lifecycle.

## Packaging a handoff release

The `pack:handoff` scripts produce a self-contained `.tgz` that bundles `node_modules` and a self-contained `RepoAst.CSharp` binary so the target machine needs only Node.js — no `npm install`, no `dotnet` SDK.

### Choose your target platform

```bash
# All three runtimes (win-x64, osx-x64, osx-arm64) — default
npm run pack:handoff

# Windows only
npm run pack:handoff:windows

# macOS only (Intel + Apple Silicon)
npm run pack:handoff:mac
```

Output is written to `dist/` as `cortex-<version>-<rids>.tgz`.

### Install on the target machine

```bash
npm install -g cortex-<version>-<rids>.tgz
```

Then point the MCP host at:

```
command: cortex-mcp
```

### What the script does

1. Stages all package files into a clean `dist/package-stage/` folder.
2. Runs `npm ci --omit=dev` to capture only production dependencies.
3. Runs `dotnet publish --self-contained` for each requested runtime identifier.
4. Calls `npm pack` on the stage folder to produce the `.tgz`.
5. Names the tarball `cortex-<version>-<rids>.tgz` and moves it to `dist/`.

### Requirements

| Tool | Minimum |
|------|---------|
| Node.js | 20+ |
| .NET SDK | version used by `tools/ast-csharp` |
| Git | any recent version |

### C# extractor publish modes

`tools/ast-csharp/RepoAst.CSharp.csproj` is multitargeted for `net10.0`.

- Use self-contained publish when distributing standalone executables (no .NET runtime required on target machine).
- Use framework-dependent publish when consuming the tool as a DLL/NuGet-style dependency under a managed runtime.

Examples:

```bash
# Standalone executable distribution
dotnet publish tools/ast-csharp/RepoAst.CSharp.csproj -c Release -f net8.0 -r win-x64 --self-contained true

# DLL / host-managed runtime distribution
dotnet publish tools/ast-csharp/RepoAst.CSharp.csproj -c Release -f net8.0 --self-contained false
```

## Subagent orchestration (clean context)

For coordinator-worker operation where discovery runs in subagents and the main agent receives only compact recommendations:

- Guide: [docs/subagent-orchestration.md](docs/subagent-orchestration.md)
- Measurement guide: [docs/measuring-context-size.md](docs/measuring-context-size.md)
- Prompt template: [prompts/subagent-coordinator.prompt.md](prompts/subagent-coordinator.prompt.md)

This pattern is useful when you want MCP analysis and repository exploration to stay out of the main implementation context.

## Notes

- Repo-specific conventions belong in skills, not in the analyzer.
- `cortex` stays stateless and portable: it reads repos and produces artifacts.
- The external MCP-capable agent owns reasoning, code generation, and file edits.
