# Packaging And Local Installation

## Purpose

cortex can be used from source during development or packaged into a handoff tarball that includes production dependencies and self-contained C# analyzer binaries.

## User-Facing Entry Points

Package scripts:

- `npm run analyze`
- `npm run ci`
- `npm run mcp`
- `npm test`
- `npm run build:ast-csharp`
- `npm run prepack`
- `npm run smoke:pack`
- `npm run pack:handoff`
- `npm run pack:handoff:windows`
- `npm run pack:handoff:mac`

Bins:

- `cortex`
- `cortex-mcp`

Install examples from README:

- `npm install`
- `dotnet build tools/ast-csharp`
- `npm install -g cortex-<version>-<rids>.tgz`

## How It Works

`package.json` defines package metadata:

- package name: `@cortex/cortex`
- version in this snapshot: `0.0.3`
- module type: `module`
- CLI bin: `cli/index.js`
- MCP bin: `mcp-server/index.js`

The package file list includes CLI, core, lib, MCP server, skills, analyzer tools, prompts, optional package-local docs, config, and scripts.

`scripts/package-local.ps1` creates a self-contained handoff package:

1. Checks for required commands: Node.js, npm, Git, and dotnet.
2. Creates a clean `dist/package-stage` directory.
3. Copies package files, source directories, skills, prompts, optional docs, and analyzer tools.
4. Adds production dependencies as bundled dependencies in the staged package.
5. Runs `npm ci --omit=dev --omit=optional`.
6. Publishes `tools/ast-csharp` as self-contained binaries for requested runtime identifiers.
7. Runs `npm pack`.
8. Moves the tarball to `dist/cortex-<version>-<rids>.tgz`.
9. Removes the staging directory unless `-KeepStageDir` is passed.

Default runtime identifiers are:

- `win-x64`
- `osx-x64`
- `osx-arm64`

## Data/Files Produced

Packaging writes under `cortex/cortex/dist/`:

- `package-stage/` during packaging.
- `cortex-<version>-<rids>.tgz` as the handoff tarball.

The staged package includes published C# analyzer binaries under:

- `tools/ast-csharp/publish/<rid>/`

## Important Code Paths

- `cortex/cortex/package.json`: package metadata, bins, files, scripts, dependencies.
- `cortex/cortex/scripts/package-local.ps1`: handoff packaging.
- `cortex/cortex/scripts/build-ast-csharp.js`: C# analyzer build helper.
- `cortex/cortex/scripts/install-local.ps1`: local installation helper.
- `cortex/cortex/scripts/install-local.sh`: shell local installation helper.
- `cortex/cortex/scripts/start-mcp.ps1`: PowerShell MCP startup helper.
- `cortex/cortex/scripts/start-mcp.sh`: shell MCP startup helper.
- `cortex/cortex/core/csharp-analyzer-runtime.js`: runtime-specific analyzer resolution.

## Constraints And Gaps

- Packaging requires the .NET SDK at build time.
- The handoff package is designed so target machines need Node.js but not npm install or dotnet SDK for the C# extractor.
- Optional dependency `better-sqlite3` is omitted by the handoff packaging script, so SQLite history availability depends on the packaged dependency strategy and target environment.
- Package-local docs are optional in the packaging script. The workspace-root docs in this folder are not automatically copied by that script.
