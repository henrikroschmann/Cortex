# CLI Task Briefs

## Purpose

The CLI provides direct commands for analysis, task brief generation, and persistent session management. It is the simplest way to use cortex without MCP client integration.

## User-Facing Entry Points

Top-level commands:

- `cortex analyze <repoPath> --out <dir>`
- `cortex plan <task> --repo <path>`
- `cortex run <task> --repo <path>`
- `cortex fix <task> --repo <path>`

Session commands:

- `cortex session create <objective>`
- `cortex session get <sessionId>`
- `cortex session list`
- `cortex session resume <sessionId>`
- `cortex session advance <sessionId>`
- `cortex session submit <sessionId> <nodeId> <resultJson>`
- `cortex session verify <sessionId> <resultJson>`
- `cortex session approve <sessionId> <reason>`
- `cortex session decide <sessionId> <approvalId> <decision>`
- `cortex session events <sessionId>`
- `cortex session memory <sessionId>`

## How It Works

`cli/index.js` is the package bin shim and imports `cli/index.mjs`. The ESM CLI uses Commander.

`analyze` calls `analyzeRepo` and prints pipeline progress. `plan`, `run`, and `fix` call `buildTaskEnvelope`; when a skill is suggested, they call `getSkillWithContext`. The resulting payload is printed as JSON with:

- `taskEnvelope`
- `skillExecutionBrief`
- `humanSummary`

Task envelope creation ensures the target repository is analyzed. If `.cortex/manifest.json` is missing or stale relative to the current git commit, analysis is run before the brief is built.

Session subcommands wrap the public API in `core/session/session.js`. `submit` and `verify` accept JSON inline or `-` to read JSON from stdin.

## Data/Files Produced

CLI commands can produce:

- `.cortex/` analysis artifacts through `analyze`.
- JSON task briefs printed to stdout.
- `.cortex/sessions/<sessionId>/session.json` through session creation and updates.
- `.cortex/sessions/<sessionId>/events.jsonl` through session events.
- `.cortex/sessions/<sessionId>/session_memory.json` through submitted memory.
- `.cortex/repo_memory.json` and `.cortex/case_library/` through memory and completed sessions.
- `.cortex/history.db` when SQLite history is enabled and available.

## Important Code Paths

- `cortex/cortex/cli/index.js`: CLI bin shim.
- `cortex/cortex/cli/index.mjs`: top-level CLI commands.
- `cortex/cortex/cli/commands/session.js`: session subcommands.
- `cortex/cortex/core/task-orchestrator.js`: task envelope and skill brief creation.
- `cortex/cortex/core/execution-briefs.js`: intent summaries, mode instructions, diagnostic hints, and CLI summary.
- `cortex/cortex/core/repo-state.js`: manifest freshness and auto-analysis.

## Constraints And Gaps

- CLI task brief commands do not perform code edits. They return structured guidance for an external agent or user.
- CLI output is JSON for task and session commands, so user-facing formatting is minimal.
- Invalid JSON passed to `session submit` or `session verify` fails at JSON parsing.
- The CLI relies on the same heuristic tier and skill routing as the MCP server.
