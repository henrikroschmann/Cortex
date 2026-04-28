# CLI Task Briefs

## Purpose

The CLI provides direct commands for analysis, task brief generation, and persistent session management. It is the simplest way to use Flexus without MCP client integration.

## User-Facing Entry Points

Top-level commands:

- `flexus analyze <repoPath> --out <dir>`
- `flexus plan <task> --repo <path>`
- `flexus run <task> --repo <path>`
- `flexus fix <task> --repo <path>`

Session commands:

- `flexus session create <objective>`
- `flexus session get <sessionId>`
- `flexus session list`
- `flexus session resume <sessionId>`
- `flexus session advance <sessionId>`
- `flexus session submit <sessionId> <nodeId> <resultJson>`
- `flexus session verify <sessionId> <resultJson>`
- `flexus session approve <sessionId> <reason>`
- `flexus session decide <sessionId> <approvalId> <decision>`
- `flexus session events <sessionId>`
- `flexus session memory <sessionId>`

## How It Works

`cli/index.js` is the package bin shim and imports `cli/index.mjs`. The ESM CLI uses Commander.

`analyze` calls `analyzeRepo` and prints pipeline progress. `plan`, `run`, and `fix` call `buildTaskEnvelope`; when a skill is suggested, they call `getSkillWithContext`. The resulting payload is printed as JSON with:

- `taskEnvelope`
- `skillExecutionBrief`
- `humanSummary`

Task envelope creation ensures the target repository is analyzed. If `.flexus/manifest.json` is missing or stale relative to the current git commit, analysis is run before the brief is built.

Session subcommands wrap the public API in `core/session/session.js`. `submit` and `verify` accept JSON inline or `-` to read JSON from stdin.

## Data/Files Produced

CLI commands can produce:

- `.flexus/` analysis artifacts through `analyze`.
- JSON task briefs printed to stdout.
- `.flexus/sessions/<sessionId>/session.json` through session creation and updates.
- `.flexus/sessions/<sessionId>/events.jsonl` through session events.
- `.flexus/sessions/<sessionId>/session_memory.json` through submitted memory.
- `.flexus/repo_memory.json` and `.flexus/case_library/` through memory and completed sessions.
- `.flexus/history.db` when SQLite history is enabled and available.

## Important Code Paths

- `flexus/flexus/cli/index.js`: CLI bin shim.
- `flexus/flexus/cli/index.mjs`: top-level CLI commands.
- `flexus/flexus/cli/commands/session.js`: session subcommands.
- `flexus/flexus/core/task-orchestrator.js`: task envelope and skill brief creation.
- `flexus/flexus/core/execution-briefs.js`: intent summaries, mode instructions, diagnostic hints, and CLI summary.
- `flexus/flexus/core/repo-state.js`: manifest freshness and auto-analysis.

## Constraints And Gaps

- CLI task brief commands do not perform code edits. They return structured guidance for an external agent or user.
- CLI output is JSON for task and session commands, so user-facing formatting is minimal.
- Invalid JSON passed to `session submit` or `session verify` fails at JSON parsing.
- The CLI relies on the same heuristic tier and skill routing as the MCP server.
