# Context Tiers And Artifact Loading

## Purpose

Context tiers let Flexus load the smallest useful set of `.flexus/` artifacts for a task. This gives external agents enough repository context without always loading full packed source.

## User-Facing Entry Points

- CLI task commands: `flexus plan`, `flexus run`, `flexus fix`
- MCP tools: `route_task`, `load_context`, `get_skill_with_context`
- Utility script: `node tools/context-select/index.js --manifest <manifest> --task <task>`

## How It Works

Tier definitions are generated in `manifest.json` by `tools/manifest/index.js`:

- `tier-1-orient`: manifest, architecture, entrypoints.
- `tier-2-navigate`: tier 1 plus facts and semantic index.
- `tier-3-implement`: tier 2 plus relations and merged signatures.
- `tier-4-review`: tier 3 plus compressed RepoMix.
- `tier-5-full`: tier 4 plus full RepoMix.

Task tier selection happens in `core/task-routing.js`:

- Full-context keywords such as `debug`, `trace`, `cross-cutting`, `dependency`, `impact`, and `all files` select `tier-5-full`.
- Review keywords such as `review`, `audit`, `check`, `validate`, `inspect`, `analyze`, and `lint` select `tier-4-review`.
- Implementation keywords such as `create`, `add`, `scaffold`, `wire`, `implement`, `build`, `write`, `register`, `fix`, `migrate`, `refactor`, `update`, and `extend` select `tier-3-implement`.
- Orientation keywords such as `where`, `what is`, `explain`, `describe`, `overview`, `understand`, `how does`, and `show me` select `tier-1-orient`.
- Tasks that do not match those groups fall back to `tier-2-navigate`.

`mcp-server/load-context.js` reads the manifest, resolves the tier, and returns artifact content. A single artifact is capped at 500,000 characters and marked with a truncation note when capped.

`get_skill_with_context` adjusts tier use by mode. In `plan` mode it keeps the selected tier. In `run` and `fix`, non-review tiers are raised to `tier-3-implement` so implementation briefs include relations and merged signatures.

## Data/Files Produced

Context tier metadata lives in `.flexus/manifest.json`:

- `artifacts`: path, size, and estimated token count per artifact.
- `contextTiers`: artifact keys and total estimated tokens per tier.

`load_context` returns:

- `tier`
- `totalEstimatedTokens`
- `artifacts[]` with key, path, size, estimated tokens, and content.

## Important Code Paths

- `flexus/flexus/core/task-routing.js`: tier selection and artifact lookup.
- `flexus/flexus/tools/manifest/index.js`: tier definitions and token estimates.
- `flexus/flexus/mcp-server/load-context.js`: artifact content loading and truncation.
- `flexus/flexus/core/task-orchestrator.js`: effective tier selection for skill briefs.
- `flexus/flexus/tools/context-select/index.js`: standalone tier selection helper.

## Constraints And Gaps

- Token estimates are rough byte-based estimates using approximately one token per four bytes.
- Tier selection is keyword-based, not semantic model-based.
- `tools/context-select/index.js` imports `../../core/task-orchestrator` without a file extension in this snapshot, which may be problematic under ESM resolution depending on runtime behavior.
- Loading artifact content assumes paths in `manifest.json` are readable and current.
