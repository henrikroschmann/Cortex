# Cortex MCP Integration

The Cortex MCP (Model Context Protocol) server allows MCP-capable agents such as Claude Code, Claude Desktop, Cline, and Roo Code to interact with Cortex intelligence through tools.

## Architecture

The MCP server acts as a structured bridge to Cortex's repository analysis and session management. It enforces the **tier/context system**, ensuring that agents only see the level of detail they need for their current task, preventing "context blowing" with massive artifacts.
const server = new McpServer({
  name: "cortex",
  version: "0.1.5",
});
```

## Available Tools

The server exposes over 20 tools across several categories:

### 1. Orchestration & Graph
- `route_task`: Smart entry point. Analyzes intent, checks freshness, selects the context tier, and suggests a skill.
- `analyze_repo`: Triggers a full repository analysis.
- `get_context_budget`: Returns token, size, and local-inference safety guidance for a tier.
- `load_context`: Loads merged artifacts for a specific tier.
- `trace_impact`: Traces the impact of a symbol throughout the repository graph.
- `build_context_pack`: Builds a capability-gated context pack for a specific task.
- `list_skills`: Lists available Cortex skills/playbooks.
- `get_skill_with_context`: Loads a skill's instructions along with the required repository context.

### 2. Proposals & Lifecycle
- `create_proposal`: Creates an evidence-first proposal skeleton for a change task.
- `get_proposal`: Retrieves a proposal and its associated artifacts by ID.
- `get_proposal_status`: Retrieves the current approval and verification status of a proposal.
- `verify_proposal`: Runs the verification plan for a specific proposal.
- `run_verification`: (Legacy) Runs verification for a session or proposal.

### 3. Compliance & Planning
- `check_compliance`: Checks repository compliance against architecture contracts (ADRs/NFRs).
- `list_detectors`: Lists available compliance detectors from the v2 registry.
- `run_detector`: Runs a specific compliance detector against architecture facts.
- `run_all_detectors`: Runs all registered compliance detectors against architecture facts.
- `plan_feature`: Generates a feature plan based on graph analysis, compliance, and patterns.

### 4. Sessions
- `create_session`: Starts a new task session.
- `get_session`: Retrieves session details.
- `list_sessions`: Lists all sessions in the repository.
- `resume_session`: Resumes an existing session.

### 5. Workflow
- `advance_session`: Advances a session and returns an "execution packet" for the agent.
- `submit_node_result`: Records the result of a specific task step.
- `request_approval`: Pauses for human approval.
- `record_user_decision`: Records the human's response.

### 6. Memory & Audit
- `list_session_events`: Chronological history of the session.
- `list_session_memory`: Key facts and decisions recorded during the session.
- `get_validation_profile`: Current safety/policy rules.

Add the following to your MCP settings file (usually `~/Library/Application Support/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json`):

```json
{
  "mcpServers": {
    "cortex": {
      "command": "node",
      "args": ["/path/to/cortex/src/mcp-server/index.js"]
    }
  }
}
```

Or, if installed via NPM:

```json
{
  "mcpServers": {
    "cortex": {
      "command": "npx",
      "args": ["-y", "@henrikroschmann/cortex", "mcp"]
    }
  }
}
```

### Claude Desktop

Add to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "cortex": {
      "command": "node",
      "args": ["/absolute/path/to/cortex/src/mcp-server/index.js"]
    }
  }
}
```

### Claude Code

Claude Code should use the same MCP server and follow the workflow in [claude-code-workflow.md](claude-code-workflow.md). The recommended loop is:

1. `route_task`
2. inspect `budget` or call `get_context_budget`
3. `load_context` or `get_skill_with_context`
4. execute work in Claude Code's runtime
5. verify and return a reviewer evidence packet

## Workflow for Agents

The recommended workflow for an AI agent using Cortex via MCP is:

1. **Route**: Call `route_task` with the user's request.
2. **Budget**: Inspect the returned budget or call `get_context_budget` before loading expensive tiers.
3. **Context**: Call `load_context` or `get_skill_with_context` based on the routing advice.
4. **Session**: Call `create_session` to start tracking the work.
5. **Advance**: Call `advance_session` to get the specific execution steps.
6. **Execute**: Perform the work (reading/writing files) in the agent's runtime.
7. **Verify**: Call `run_verification` and `submit_node_result`.

## Security & Constraints

- **Tier Isolation**: The MCP server will **not** return `repo-full.xml` unless the tier is explicitly set to `tier-5-full`. This protects the agent's context window.
- **3090-first discipline**: prefer bounded tiers and sequential tool loops before escalating to `tier-5-full` in local inference workflows.
- **Path Safety**: Pseudo-paths like `@workspace:` are rejected. Absolute or relative filesystem paths must be used.
- **Size Limits**: Any single artifact content is capped at 500,000 characters.

See also:

- [claude-code-workflow.md](claude-code-workflow.md)
- [research/local-llm-gateway-contract.md](research/local-llm-gateway-contract.md)
- [roadmap/3090-first-baseline.md](roadmap/3090-first-baseline.md)
- [review-evidence-packet.md](review-evidence-packet.md)
