# Session Workflow System

## Purpose

Persistent sessions turn a task into a tracked engineering workflow with state, events, approvals, verification, repair, documentation, review, memory, and optional SQLite history.

## User-Facing Entry Points

CLI:

- `flexus session create`
- `flexus session get`
- `flexus session list`
- `flexus session resume`
- `flexus session advance`
- `flexus session submit`
- `flexus session verify`
- `flexus session approve`
- `flexus session decide`
- `flexus session events`
- `flexus session memory`

MCP:

- `create_session`
- `get_session`
- `list_sessions`
- `resume_session`
- `advance_session`
- `submit_node_result`
- `run_verification`
- `request_approval`
- `record_user_decision`
- `list_session_events`
- `list_session_memory`

## How It Works

`createSession` builds a task envelope, policy, task graph, execution adapter, and skill execution brief. It writes initial session state under `.flexus/sessions/<sessionId>/`.

The task graph is created by `core/tasks/task-graph-builder.js`. Standard nodes are:

- `analyze`: pre-completed after analysis.
- `select_context`: pre-completed with the selected tier.
- `select_skill`: pre-completed with the suggested skill.
- `plan`: produces a decision-ready plan.
- `approval`: included only when policy requires approval for high-risk mutations.
- `implement`: expected to perform the code change in an external agent runtime.
- `verify`: records validation results.
- `repair`: skipped by default, reactivated when verification fails.
- `docs`: updates target repo documentation.
- `review`: prepares the final review summary.

In `plan` mode, implementation, verification, repair, docs, and review nodes are marked skipped. In `run` and `fix` modes, the full workflow is available.

`advanceSession` finds the next actionable node, loads context, evaluates policy, and returns an execution packet. `submitNodeResult` records the result, updates node status, persists memory from the result, and completes or routes the workflow as needed.

## Data/Files Produced

Session files live under `.flexus/sessions/<sessionId>/`:

- `session.json`: current session state.
- `events.jsonl`: append-only event log.
- `session_memory.json`: discoveries, assumptions, blockers, and decisions captured from node results.

Repo-level files:

- `.flexus/repo_memory.json`
- `.flexus/case_library/<sessionId>.json` for completed promoted cases.
- `.flexus/history.db` when SQLite history is enabled and available.

## Important Code Paths

- `flexus/flexus/core/session/session.js`: public session API.
- `flexus/flexus/core/session/session-lifecycle.js`: initial session object and status transitions.
- `flexus/flexus/core/session/session-state.js`: session file paths and persistence.
- `flexus/flexus/core/session/session-events.js`: event log read/write.
- `flexus/flexus/core/tasks/task-graph-builder.js`: workflow node construction.
- `flexus/flexus/core/tasks/task-sequencer.js`: next-node selection and repair routing.
- `flexus/flexus/core/tasks/execution-context.js`: execution packet creation.
- `flexus/flexus/core/tasks/task-state.js`: node status transitions and result merging.

## Constraints And Gaps

- Session workflows coordinate execution but do not perform source edits directly.
- The code uses `.flexus` as the session root, while some variable names call it `brainDir`.
- Session completion promotes a case into `.flexus/case_library/`.
- Tests include some hand-written session states; they verify session APIs without always running the full analysis pipeline.
