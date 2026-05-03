---
name: extract-context-tiers
description: Select minimum Cortex artifact tiers for task-focused repository context.
---

# Extract Context Tiers

Extract context tiers from an analyzed Cortex repository to identify minimum-viable artifact sets for different task types.

## When to Use

- Understand context requirements for a task
- Optimize LLM context window usage
- Determine which artifacts to load for analysis
- Review tier composition and symbol distribution
- Plan multi-tier data loading strategies

## Overview

The tier extraction system analyzes a repository and maps its artifacts to five context tiers, each designed for different task types:

| Tier | Name | Use Case |
|------|------|----------|
| tier-1 | Orient | Understanding what exists, exploring structure |
| tier-2 | Navigate | Locating specific code, tracing relationships |
| tier-3 | Implement | Adding features, fixing bugs, refactoring |
| tier-4 | Review | Code review, auditing, validation |
| tier-5 | Full | Debugging, impact analysis, cross-cutting concerns |

## CLI Usage

```bash
# Analyze repo and extract tier for a task
cortex analyze <repoPath> --tier "scaffold new service"

# Output only JSON
cortex analyze <repoPath> --tier "fix bug" --format json

# Output only Markdown
cortex analyze <repoPath> --tier "review code" --format markdown
```

## Output Format

### JSON Output

```json
{
  "task": "scaffold new service",
  "selectedTier": "tier-3-implement",
  "estimatedTokens": 15000,
  "artifacts": [
    { "key": "system-overview", "estimatedTokens": 2000 },
    { "key": "repo-signatures", "estimatedTokens": 8000 },
    { "key": "repo-relations", "estimatedTokens": 5000 }
  ],
  "tierDefinition": {
    "description": "Full code context for implementation tasks"
  }
}
```

### Markdown Output

```markdown
# Context Tier Extraction

**Repository:** /path/to/repo
**Task:** scaffold new service
**Selected Tier:** tier-3-implement
**Estimated Tokens:** 15,000

## Tier Definition

Full code context for implementation tasks...

## Artifacts

| Artifact | Estimated Tokens |
|----------|------------------|
| system-overview | 2,000 |
| repo-signatures | 8,000 |
| repo-relations | 5,000 |
```

## Tier Selection Logic

The system uses keyword matching to select the appropriate tier:

- **tier-5-full**: debug, trace, cross-cutting, dependency, impact, all files
- **tier-4-review**: review, audit, check, validate, inspect, analyze, lint
- **tier-3-implement**: create, add, scaffold, wire, implement, build, write, fix, migrate, refactor
- **tier-2-navigate**: (default when no keywords match)
- **tier-1-orient**: where, what is, explain, overview, how does, show me

## Integration

This skill is automatically invoked when using:

```bash
cortex analyze <repo> --tier "<task description>"
```

The tier extraction runs after the full analysis pipeline completes, reading from the generated `manifest.json` to determine artifact availability and token estimates.
