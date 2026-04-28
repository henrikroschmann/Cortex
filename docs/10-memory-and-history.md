# Memory And History

## Purpose

Flexus keeps lightweight JSON memory for sessions and an optional SQLite history database for queryable workflow records. Memory captures what the agent learned during a session; history captures tasks, decisions, context access, and artifact versions.

## User-Facing Entry Points

CLI:

- `flexus session memory <sessionId>`
- `flexus session events <sessionId>`

MCP:

- `list_session_memory`
- `list_session_events`

Environment:

- `AGENT_BRAIN_HISTORY_ENABLED=false` disables SQLite history.

## How It Works

JSON memory is managed by `core/memory/memory-store.js`.

Repo memory is stored at `.flexus/repo_memory.json` and contains:

- `conventions`
- `validationRecipes`
- `commonPaths`
- `preferredCommands`
- `casesPromoted`

Session memory is stored at `.flexus/sessions/<sessionId>/session_memory.json` and contains:

- `discoveries`
- `assumptions`
- `blockers`
- `decisions`

When a node result contains a `memory` object with those arrays, `submitNodeResult` appends the entries to session memory. Completed sessions are promoted into `.flexus/case_library/<sessionId>.json` and referenced from repo memory.

SQLite history is managed by `core/history-store.js`. It is enabled by default unless disabled through options or `AGENT_BRAIN_HISTORY_ENABLED`. If `better-sqlite3` is missing or cannot load, Flexus degrades gracefully and continues without history.

The MCP server starts a history session on boot when history initializes successfully.

## Data/Files Produced

JSON files:

- `.flexus/repo_memory.json`
- `.flexus/sessions/<sessionId>/session_memory.json`
- `.flexus/case_library/<sessionId>.json`
- `.flexus/sessions/<sessionId>/events.jsonl`

SQLite database:

- `.flexus/history.db`
- `.flexus/history.db-shm`
- `.flexus/history.db-wal`

SQLite tables:

- `sessions`
- `task_history`
- `decision_log`
- `decision_log_fts`
- `context_access`
- `artifact_versions`

Default retention is 30 days. Retention is enforced by pruning expired task, decision, context access, and artifact version rows, and marking old active sessions expired.

## Important Code Paths

- `flexus/flexus/core/memory/memory-store.js`: JSON memory and case promotion.
- `flexus/flexus/core/history-store.js`: SQLite schema and history APIs.
- `flexus/flexus/core/session/session-history.js`: session event to history logging bridge.
- `flexus/flexus/core/session/session.js`: appends memory from node results.
- `flexus/flexus/mcp-server/tools/memory-tools.js`: event and memory query tools.
- `flexus/flexus/test/history-store.test.js`: history store tests.
- `flexus/flexus/test/integration/session-workflow.test.js`: session history logging tests.

## Constraints And Gaps

- MCP memory tools expose JSON event and memory files, not direct SQLite search.
- SQLite FTS search exists in `createHistoryStore().searchSessionContext`, but no top-level MCP tool exposes it in this snapshot.
- `better-sqlite3` is optional, so history can be disabled by missing native dependency or runtime incompatibility.
- History uses a 30-day default retention window unless configured otherwise.
