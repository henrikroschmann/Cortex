# Flexus System Overview

## Purpose

Flexus is a portable repository intelligence generator and orchestration helper. It analyzes a target repository, writes structured context artifacts under that repository's `.flexus/` directory, and exposes that context through a CLI and an MCP stdio server.

Flexus does not embed an LLM runtime. The external agent owns reasoning, code generation, file edits, and validation. Flexus provides repo context, task routing, skill guidance, execution briefs, session state, and memory/history support.

## User-Facing Entry Points

- `flexus analyze <repoPath> --out <dir>` generates `.flexus` artifacts.
- `flexus plan <task> --repo <path>` creates a planning brief.
- `flexus run <task> --repo <path>` creates an execution brief.
- `flexus fix <task> --repo <path>` creates a diagnostic execution brief.
- `flexus session ...` manages persistent workflow sessions.
- `flexus-mcp` starts the MCP stdio server.
- `npm run mcp`, `npm test`, `npm run ci`, and package scripts support development and distribution.

## How It Works

The high-level lifecycle is:

1. Analyze a repository into `.flexus/` artifacts.
2. Select a context tier based on the task.
3. Match the task to a bundled skill when possible.
4. Build a task envelope or persistent session.
5. Load the selected artifacts and skill guidance.
6. Return a structured brief to an external MCP-capable agent.
7. Track session progress, verification results, approvals, and memory when using sessions.

The main package is `@flexus/flexus` in `flexus/flexus/package.json`. It exposes two bins:

- `flexus`: CLI entry point at `cli/index.js`.
- `flexus-mcp`: MCP server entry point at `mcp-server/index.js`.

## Data/Files Produced

The main output is a `.flexus/` folder inside the analyzed repository. It can contain analysis artifacts, sessions, memory files, promoted case records, and SQLite history.

The analysis artifacts include packed source, signatures, facts, entrypoints, relations, semantic index, architecture summary, and manifest metadata.

## Important Code Paths

- `flexus/flexus/cli/index.mjs`: CLI command registration.
- `flexus/flexus/cli/index.js`: bin shim that imports the ESM CLI.
- `flexus/flexus/lib/analyze-repo.js`: full analysis pipeline.
- `flexus/flexus/core/task-orchestrator.js`: task envelopes and skill/context composition.
- `flexus/flexus/mcp-server/index.js`: MCP server setup and top-level tools.
- `flexus/flexus/core/session/session.js`: persistent workflow session API.
- `flexus/flexus/core/workflow-constants.js`: shared statuses, node types, validation profiles, and adapters.

## Constraints And Gaps

- Flexus is intentionally a context and workflow backbone, not an editing agent.
- Network access can be needed for remote repo clone or on-demand `npx repomix`, but the workflow policy defaults to offline-safe execution planning.
- The package README title says `Agent Brain`, while package metadata and commands use Flexus.
- Some comments contain older naming such as `brainDir`; this refers to the `.flexus/` directory.
