# Skill Routing And Bundled Skills

## Purpose

Skills give cortex task-specific guidance that can be attached to CLI or MCP briefs. Skill routing selects the best skill from `skills/` using lightweight metadata and trigger matching.

## User-Facing Entry Points

- CLI task commands: `cortex plan`, `cortex run`, `cortex fix`
- MCP tools: `route_task`, `list_skills`, `get_skill_with_context`
- Session creation: selects a skill as part of the initial task envelope.

## How It Works

Each skill is a directory under `cortex/cortex/skills` containing `SKILL.md`.

`core/skill-matcher.js`:

1. Lists skill directories that contain `SKILL.md`.
2. Parses simple YAML-like frontmatter for `name` and `description`.
3. Extracts trigger phrases from a `## When to Use` section.
4. Scores a task against the directory name, display name, description words, and trigger phrases.
5. Returns the highest-scoring skill.

If no skill scores above zero, the matcher falls back to `update-repo-documentation` when present. Otherwise it returns the first available skill by id.

`get_skill_with_context` returns:

- selected skill metadata and full content.
- supplemental skills.
- selected context artifacts.
- mode-specific instructions.
- diagnostic hints for `fix` mode.
- the original task envelope.

`update-repo-documentation` is always added as a supplemental skill for `plan`, `run`, and `fix` modes when it exists.

## Data/Files Produced

Skill routing itself does not write files. It reads `SKILL.md` files and includes skill content in task envelopes and execution briefs.

Current bundled skill directories in this workspace snapshot:

- `analyze-repo-patterns`
- `migrate-analyze-domain`
- `migrate-convert-domain`
- `migrate-convert-page`
- `migrate-lookup-pattern`
- `skill-template`
- `update-repo-documentation`

## Important Code Paths

- `cortex/cortex/core/skill-matcher.js`: parsing, trigger extraction, scoring, fallback.
- `cortex/cortex/core/task-orchestrator.js`: attaches selected and supplemental skills to briefs.
- `cortex/cortex/core/execution-briefs.js`: includes documentation skill in mode instructions.
- `cortex/cortex/skills/update-repo-documentation/SKILL.md`: supplemental docs guidance.
- `cortex/cortex/mcp-server/index.js`: `list_skills` and `get_skill_with_context` MCP tools.

## Constraints And Gaps

- Frontmatter parsing is intentionally simple and only handles `key: value` lines.
- Trigger extraction depends on a `## When to Use` section.
- Scoring is keyword-based and can match loosely.
- Skills provide guidance only. External agents are responsible for applying that guidance.
