# Analyzer Tools Reference

## Purpose

The tools under `flexus/flexus/tools` generate the artifacts used by Flexus context tiers. This reference summarizes each tool's role, inputs, outputs, and limitations.

## User-Facing Entry Points

Most tools are invoked by `flexus analyze` through `lib/analyze-repo.js`. Some can also be run directly with `node` or, for C#, through the published .NET executable.

## How It Works

`ast-csharp` parses C# files with Roslyn:

- Input: `--repo`, `--out`.
- Output: `repo_signatures_csharp.json`.
- Captures namespaces, type names, type kinds, constructors, and public method signatures.

`ast-ts` parses JS, JSX, TS, and TSX files with `ts-morph`:

- Input: `--repo`, `--out`.
- Output: `repo_signatures_ts.json`.
- Captures imports, CommonJS requires, exports, top-level functions, classes, calls, React components, hooks, and framework/file detections.

`merge-signatures` combines language outputs:

- Input: `--csharp`, `--ts`, `--out`.
- Output: `repo_signatures_all.json`.
- Shape: `{ generatedAtUtc, csharp, typescript }`.

`facts` turns signatures into grounded facts:

- Input: `--repo`, `--signatures`, `--out`.
- Output: `repo_facts.json`.
- Detects entrypoints, HTTP bootstrap, route handlers, UI surfaces, pages, components, hooks, services, data access, message consumers, publishers, and external integrations.

`entrypoints` filters facts:

- Input: `--facts`, `--out`.
- Output: `repo_entrypoints.json`.
- Keeps fact kinds `entrypoint`, `http-bootstrap`, `route-handler`, and `page`.

`relations` builds lightweight dependency relations:

- Input: `--repo`, `--signatures`, `--facts`, `--out`.
- Output: `repo_relations.json`.
- Resolves relative JS/TS imports where possible and tags internal, external, service-to-data-access, and data-access-to-external-package relations.

`semantic-index` tags files:

- Input: `--repo`, `--signatures`, `--facts`, `--out`.
- Output: `repo_index.json`.
- Tags files with labels such as API endpoint, message consumer, request handling, data access, business logic, registration, middleware, page UI, UI component, React hook, query, command, event-related, persistence, and external integration.

`architecture` creates a markdown summary:

- Input: `--repo`, `--index`, `--signatures`, `--facts`, `--relations`, `--entrypoints`, `--out`.
- Output: `repo_architecture.md`.
- Summarizes entrypoints, request/message flow, persistence, UI, external integrations, signature counts, and confidence gaps.

`manifest` records artifact metadata:

- Input: `--repo`, `--outDir`, `--out`.
- Output: `manifest.json`.
- Captures git commit, branch, generation time, artifact paths, size, estimated tokens, and context tiers.

`context-select` selects artifacts from a manifest:

- Input: `--manifest`, `--task`, optional `--tier`.
- Output: JSON with tier, estimated tokens, and artifacts.

`semantic-index` and other helper directories are included in package distribution through `package.json`.

## Data/Files Produced

The analyzer tools produce the standard `.flexus` analysis artifact set documented in [02-analysis-pipeline.md](02-analysis-pipeline.md).

## Important Code Paths

- `flexus/flexus/tools/ast-csharp/Program.cs`
- `flexus/flexus/tools/ast-ts/index.js`
- `flexus/flexus/tools/merge-signatures/index.js`
- `flexus/flexus/tools/facts/index.js`
- `flexus/flexus/tools/entrypoints/index.js`
- `flexus/flexus/tools/relations/index.js`
- `flexus/flexus/tools/semantic-index/index.js`
- `flexus/flexus/tools/architecture/index.js`
- `flexus/flexus/tools/manifest/index.js`
- `flexus/flexus/tools/context-select/index.js`

## Constraints And Gaps

- The tools are designed for useful context extraction, not full static analysis.
- C# extraction is syntax-based and does not resolve symbols semantically.
- JS/TS relation resolution is import-based and does not build a full runtime call graph.
- Fact confidence values communicate heuristic strength, not certainty.
- The architecture summary is generated from extracted facts and relations and should be treated as an orientation aid.
