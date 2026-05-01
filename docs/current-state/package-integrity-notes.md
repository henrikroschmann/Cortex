# Package Integrity Notes

## Current risk

`package.json` appears to reference some root paths that may not exist in the current checkout:

- `mcp-server/`
- root `skills`
- root `scripts`

If these entries are declared but absent, publishing, binary startup, `npm pack`, prepack scripts, and handoff workflows may fail.

## Recommendation for v0.0.4

Treat v0.0.4 as an Analyzer Integrity Release.

Either:

1. add the expected root entrypoints and directories, or
2. update `package.json` to match the actual current `src/` layout.

## Required package smoke checks

Add tests or scripts for:

```bash
npm test
npm pack --dry-run
node cli/index.js --help
node cli/index.js analyze ./fixtures/simple-ts --out ./tmp/cortex
node cli/index.js trace-impact <known-symbol> --graph ./tmp/cortex/graph
```

If `cortex-mcp` is declared, add:

```bash
node mcp-server/index.js --help
```

or remove the binary until it exists.

## Rule

Package metadata must not promise capabilities that the runtime cannot start.
