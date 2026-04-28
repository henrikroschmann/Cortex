# cortex Feature Index

## Purpose

This folder documents the cortex system feature by feature. The docs are grounded in the implementation under `cortex/cortex` and are intended to help engineers understand what cortex provides, how the pieces fit together, and where to look in the code.

These docs live at the workspace root (`docs/`), not inside the npm package folder. The package metadata in `cortex/cortex/package.json` can include a package-local `docs` directory, but this documentation set is intentionally outside the package because it was requested at the Cortex workspace root.

## Feature Map

| Feature | Document |
| --- | --- |
| System boundaries and lifecycle | [01-system-overview.md](01-system-overview.md) |
| Repository analysis pipeline | [02-analysis-pipeline.md](02-analysis-pipeline.md) |
| Context tiers and artifact loading | [03-context-tiers-and-artifact-loading.md](03-context-tiers-and-artifact-loading.md) |
| CLI task briefs and commands | [04-cli-task-briefs.md](04-cli-task-briefs.md) |
| MCP server tools | [05-mcp-server-tools.md](05-mcp-server-tools.md) |
| Skill routing and bundled skills | [06-skill-routing-and-bundled-skills.md](06-skill-routing-and-bundled-skills.md) |
| Persistent workflow sessions | [07-session-workflow-system.md](07-session-workflow-system.md) |
| Policy, approvals, and safety | [08-policy-approval-and-safety.md](08-policy-approval-and-safety.md) |
| Verification, repair, and review | [09-verification-repair-and-review.md](09-verification-repair-and-review.md) |
| Memory and SQLite history | [10-memory-and-history.md](10-memory-and-history.md) |
| Analyzer tool reference | [11-analyzer-tools-reference.md](11-analyzer-tools-reference.md) |
| Packaging and local installation | [12-packaging-and-local-installation.md](12-packaging-and-local-installation.md) |
| Prompts and subagent orchestration | [13-prompts-and-subagent-orchestration.md](13-prompts-and-subagent-orchestration.md) |

## How To Read These Docs

Start with the overview, then follow the path that matches the task:

- For repo analysis behavior, read the analysis pipeline, context tiers, and analyzer tools reference.
- For agent integration, read MCP server tools, skill routing, and session workflow.
- For execution governance, read policy approvals, verification, and memory/history.
- For distribution, read packaging and local installation.

## Important Code Paths

The main implementation is in `cortex/cortex`:

- `README.md`: current user-facing description and examples.
- `package.json`: npm package metadata, commands, bins, dependencies, and packed file list.
- `cli/`: command-line entry points.
- `lib/analyze-repo.js`: analysis pipeline coordinator.
- `mcp-server/`: MCP stdio server, context loader, and MCP tool registration.
- `core/`: task routing, sessions, policy, verification, history, memory, and workflow logic.
- `tools/`: analyzer scripts that produce `.cortex` artifacts.
- `skills/`: bundled skills used for task routing and execution guidance.
- `prompts/`: subagent orchestration prompt templates.
- `test/`: behavioral coverage for routing, sessions, policy, verification, history, analyzer tools, and README expectations.

## Constraints And Gaps

- These docs describe the current code, not a future product roadmap.
- Generated dependencies and outputs such as `node_modules`, `dist`, `obj`, and `.cortex/history.db*` are only mentioned when they affect system behavior.
- Some README links point to package-local docs that are not present in this workspace snapshot. The prompt files exist, but the referenced package docs are absent.
