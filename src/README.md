# @flexus/flexus

Portable repo intelligence generator for AI-assisted development.

## Installation

```bash
npm install -g @flexus/flexus
```

## CLI Usage

```bash
# Analyze a repository
flexus analyze <repoPath>

# Output to custom directory
flexus analyze <repoPath> -o <outputDir>
```

## API Usage

```javascript
import { analyzeRepo } from "@flexus/flexus/lib/analyze-repo.js";

await analyzeRepo("/path/to/repo", "./output", {
  stdio: "inherit",
  log: console.log
});
```

## Modules

| Path | Description |
|------|-------------|
| `./src/index.mjs` | CLI entry point |
| `./src/lib/analyze-repo.js` | Main analysis engine |
| `./src/core/` | Core business logic (orchestration, routing, verification) |
| `./src/tools/` | Analyzer tools (AST, context, facts, relations) |

## Requirements

- Node.js >= 18.0.0