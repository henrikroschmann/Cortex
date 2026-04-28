# cortex System Overview

## Purpose

cortex is a portable repository intelligence generator and orchestration helper. It analyzes a target repository, writes structured context artifacts under that repository's `.cortex/` directory, and exposes that context through a CLI and an MCP stdio server.

cortex does not embed an LLM runtime. The external agent owns reasoning, code generation, file edits, and validation. cortex provides repo context, task routing, skill guidance, execution briefs, session state, and memory/history support.

## User-Facing Entry Points

- `cortex analyze <repoPath> --out <dir>` generates `.cortex` artifacts.
- `cortex plan <task> --repo <path>` creates a planning brief.
- `cortex run <task> --repo <path>` creates an execution brief.
- `cortex fix <task> --repo <path>` creates a diagnostic execution brief.
- `cortex session ...` manages persistent workflow sessions.
- `cortex-mcp` starts the MCP stdio server.
- `npm run mcp`, `npm test`, `npm run ci`, and package scripts support development and distribution.

## How It Works

The high-level lifecycle is:

1. Analyze a repository into `.cortex/` artifacts.
2. Select a context tier based on the task.
3. Match the task to a bundled skill when possible.
4. Build a task envelope or persistent session.
5. Load the selected artifacts and skill guidance.
6. Return a structured brief to an external MCP-capable agent.
7. Track session progress, verification results, approvals, and memory when using sessions.

The main package is `@cortex/cortex` in `cortex/cortex/package.json`. It exposes two bins:

- `cortex`: CLI entry point at `cli/index.js`.
- `cortex-mcp`: MCP server entry point at `mcp-server/index.js`.

## Data/Files Produced

The main output is a `.cortex/` folder inside the analyzed repository. It can contain analysis artifacts, sessions, memory files, promoted case records, and SQLite history.

The analysis artifacts include packed source, signatures, facts, entrypoints, relations, semantic index, architecture summary, and manifest metadata.

## Important Code Paths

- `cortex/cortex/cli/index.mjs`: CLI command registration.
- `cortex/cortex/cli/index.js`: bin shim that imports the ESM CLI.
- `cortex/cortex/lib/analyze-repo.js`: full analysis pipeline.
- `cortex/cortex/core/task-orchestrator.js`: task envelopes and skill/context composition.
- `cortex/cortex/mcp-server/index.js`: MCP server setup and top-level tools.
- `cortex/cortex/core/session/session.js`: persistent workflow session API.
- `cortex/cortex/core/workflow-constants.js`: shared statuses, node types, validation profiles, and adapters.

## Constraints And Gaps

- cortex is intentionally a context and workflow backbone, not an editing agent.
- Network access can be needed for remote repo clone or on-demand `npx repomix`, but the workflow policy defaults to offline-safe execution planning.
- The package README title says `Agent Brain`, while package metadata and commands use cortex.
- Some comments contain older naming such as `brainDir`; this refers to the `.cortex/` directory.
