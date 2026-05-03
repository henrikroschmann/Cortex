# @henrikroschmann/cortex

Portable repo intelligence generator for AI-assisted development.

## Installation

```bash
npm install -g @henrikroschmann/cortex
```

## CLI Usage

```bash
# Analyze a repository
cortex analyze <repoPath>

# Output to custom directory
cortex analyze <repoPath> -o <outputDir>
```

## API Usage

```javascript
import { analyzeRepo, buildContextPack, createProposalSkeleton } from "@henrikroschmann/cortex";

await analyzeRepo("/path/to/repo", "./output", {
  stdio: "inherit",
  log: console.log
});
```

## Modules

| Path | Description |
|------|-------------|
| `./src/index.mjs` | ESM library entry point |
| `./src/cli.mjs` | CLI entry point |
| `./src/lib/analyze-repo.js` | Main analysis engine |
| `./src/core/` | Core business logic (orchestration, routing, verification) |
| `./src/tools/` | Analyzer tools (AST, context, facts, relations) |

## Requirements

- Node.js >= 18.0.0
