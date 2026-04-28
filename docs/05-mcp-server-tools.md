# MCP Server Tools

## Purpose

The MCP server exposes Flexus analysis, routing, skill, context, session, workflow, memory, and validation functionality over stdio for MCP-capable clients.

## User-Facing Entry Points

- Package bin: `flexus-mcp`
- npm script: `npm run mcp`
- Direct command: `node mcp-server/index.js`

Top-level MCP tools:

- `route_task`
- `analyze_repo`
- `load_context`
- `list_skills`
- `get_skill_with_context`

Session lifecycle tools:

- `create_session`
- `get_session`
- `list_sessions`
- `resume_session`

Workflow tools:

- `advance_session`
- `submit_node_result`
- `run_verification`
- `request_approval`
- `record_user_decision`

Memory and validation tools:

- `list_session_events`
- `list_session_memory`
- `get_validation_profile`

## How It Works

`mcp-server/index.js` creates an `McpServer` named `flexus`, registers tool schemas with `zod`, starts optional SQLite history, and connects to `StdioServerTransport`.

The common MCP flow is:

1. Client calls `route_task` with a natural-language task, repo path, and optional mode.
2. Flexus checks analysis freshness, triggers analysis if needed, selects a tier, and suggests a skill.
3. Client calls `get_skill_with_context` for the suggested skill.
4. Flexus loads the selected artifact tier and returns skill content, supplemental skills, mode instructions, and task envelope details.
5. The external client performs reasoning, editing, and validation.

For persistent workflows, the client can create a session, repeatedly advance it, execute the returned packet, and submit node results. Approval and verification tools update the session graph and event history.

## Data/Files Produced

MCP tools can produce the same files as the CLI:

- Analysis artifacts under `.flexus/`.
- Session state and event files under `.flexus/sessions/`.
- Memory files and promoted cases under `.flexus/`.
- SQLite history under `.flexus/history.db` when available.

Tool responses are returned as MCP text content containing pretty-printed JSON.

## Important Code Paths

- `flexus/flexus/mcp-server/index.js`: server setup and top-level tool registration.
- `flexus/flexus/mcp-server/load-context.js`: context loading.
- `flexus/flexus/mcp-server/tools/session-tools.js`: session lifecycle tools.
- `flexus/flexus/mcp-server/tools/workflow-tools.js`: workflow progression and approval tools.
- `flexus/flexus/mcp-server/tools/memory-tools.js`: event, memory, and validation profile tools.
- `flexus/flexus/core/task-orchestrator.js`: routing and skill/context composition.
- `flexus/flexus/core/session/session.js`: session behavior behind the tools.

## Constraints And Gaps

- stdout is reserved for MCP JSON-RPC. Freeform logs go to stderr.
- `analyze_repo` shells out to the CLI, so analysis failures surface as captured output.
- The MCP server initializes SQLite history for `process.cwd()`, while session-level APIs can also log history for target repo operations.
- MCP tools provide workflow packets and state transitions; they do not directly edit source files.
