# Analysis Pipeline

## Purpose

The analysis pipeline turns a local or remote repository into a standard `.cortex/` context folder. The generated artifacts are used by CLI task briefs, MCP tools, context loading, skill routing, and sessions.

## User-Facing Entry Points

- CLI: `cortex analyze <repoPath> --out <dir>`
- npm script: `npm run analyze`
- CI script: `npm run ci`
- MCP tool: `analyze_repo`
- Automatic routing: `route_task`, `plan`, `run`, `fix`, and session creation can trigger analysis when the manifest is stale or missing.

## How It Works

`lib/analyze-repo.js` coordinates the pipeline:

1. Resolve the repo path.
2. If the input is an HTTP URL or `.git` path, clone it shallowly into a temporary folder.
3. Ensure the output directory exists.
4. Generate full and compressed RepoMix XML.
5. Detect whether the repository contains C# files and JS/TS files.
6. Run the C# extractor when `.cs` files exist, otherwise write an empty C# signature JSON.
7. Run the JS/TS extractor when script files exist, otherwise write an empty TS signature JSON.
8. Merge C# and JS/TS signatures.
9. Generate facts from signatures and naming patterns.
10. Extract likely entrypoints from facts.
11. Generate lightweight dependency relations.
12. Generate a semantic file index.
13. Generate an architecture summary.
14. Generate the manifest with artifact metadata and context tiers.

The pipeline has a resume behavior for partially generated output: if `manifest.json` is absent but other expected artifacts exist, generated steps with existing outputs are skipped.

## Data/Files Produced

The pipeline writes these files under the selected output directory, usually `.cortex/`:

- `repo-full.xml`: full RepoMix packed source.
- `repo-compressed.xml`: compressed RepoMix packed source.
- `repo_signatures_csharp.json`: Roslyn-based C# type and public method signatures.
- `repo_signatures_ts.json`: JS/TS imports, exports, functions, classes, calls, components, hooks, and detections.
- `repo_signatures_all.json`: merged C# and JS/TS signatures.
- `repo_facts.json`: inferred repo facts with provenance and confidence.
- `repo_entrypoints.json`: facts filtered to entrypoint-like categories.
- `repo_relations.json`: import and lightweight dependency relations.
- `repo_index.json`: semantic tags by file.
- `repo_architecture.md`: concise generated architecture summary.
- `manifest.json`: artifact paths, sizes, estimated tokens, git commit, branch, and context tiers.

## Important Code Paths

- `cortex/cortex/lib/analyze-repo.js`: pipeline coordinator.
- `cortex/cortex/repomix.config.json`: RepoMix configuration.
- `cortex/cortex/tools/ast-csharp/Program.cs`: C# signature extractor.
- `cortex/cortex/tools/ast-ts/index.js`: JS/TS extractor.
- `cortex/cortex/tools/merge-signatures/index.js`: signature merger.
- `cortex/cortex/tools/facts/index.js`: fact generation.
- `cortex/cortex/tools/entrypoints/index.js`: entrypoint selection.
- `cortex/cortex/tools/relations/index.js`: relation generation.
- `cortex/cortex/tools/semantic-index/index.js`: semantic index generation.
- `cortex/cortex/tools/architecture/index.js`: architecture markdown generation.
- `cortex/cortex/tools/manifest/index.js`: manifest and tier metadata generation.

## Constraints And Gaps

- RepoMix is run through `npx repomix`; if it is not available locally, it can download on demand.
- C# extraction uses syntactic Roslyn parsing and extracts type declarations, constructors, and public method signatures. It does not do semantic compilation.
- JS/TS extraction uses `ts-morph` with broad compiler settings and focuses on top-level structure and common framework signals.
- Facts, relations, semantic index, and architecture summary are heuristic and conservative.
- Remote repositories are shallow-cloned into a temporary directory; generated artifacts describe the clone, not the original working copy path.
