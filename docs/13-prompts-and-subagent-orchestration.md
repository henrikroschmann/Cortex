# Prompts And Subagent Orchestration

## Purpose

Flexus includes prompt templates for coordinator-worker workflows where repo discovery and review can be delegated while the main agent receives compact recommendations.

## User-Facing Entry Points

Prompt files:

- `flexus/flexus/prompts/subagent-coordinator.prompt.md`
- `flexus/flexus/prompts/subagent-reviewer.prompt.md`

README references:

- `docs/subagent-orchestration.md`
- `docs/measuring-context-size.md`
- `prompts/subagent-coordinator.prompt.md`

The prompt files are included in the npm package file list through `package.json`.

## How It Works

The coordinator prompt is intended to guide a main agent that uses Flexus MCP context and skill routing while keeping heavy repository exploration outside the main implementation context.

The reviewer prompt is intended for focused review of proposed changes, risks, validation gaps, and documentation expectations.

The README describes this as "Subagent orchestration (clean context)" and positions it as useful when MCP analysis and repository exploration should stay out of the main implementation context.

## Data/Files Produced

The prompt templates do not write files by themselves. They are static markdown assets used by external agents or humans to structure agent workflows.

When a session workflow is used with subagents, normal Flexus session outputs can still be produced:

- `.flexus/sessions/<sessionId>/session.json`
- `.flexus/sessions/<sessionId>/events.jsonl`
- `.flexus/sessions/<sessionId>/session_memory.json`
- `.flexus/history.db` when enabled

## Important Code Paths

- `flexus/flexus/prompts/subagent-coordinator.prompt.md`
- `flexus/flexus/prompts/subagent-reviewer.prompt.md`
- `flexus/flexus/README.md`: subagent orchestration section.
- `flexus/flexus/package.json`: includes `prompts` and optional `docs` in package files.

## Constraints And Gaps

- In this workspace snapshot, the README links to package-local docs files under the package `docs` directory, but that directory is not present.
- Prompt templates are guidance only. Flexus does not spawn subagents or execute multi-agent workflows directly.
- The actual delegation mechanism belongs to the external agent runtime.
