# Package Integrity Notes

## Status

Implemented for the current package surface; additional supply-chain hardening is planned.

## Current Runtime Evidence

- Package name and version are declared in `package.json`: `@henrikroschmann/cortex` v0.1.1.
- CLI binary is declared as `cortex -> cli/index.js`.
- Package exports are declared for:
  - `.`
  - `./lib`
  - `./core`
  - `./tools`
- `test/package-integrity.test.js` verifies:
  - declared binaries point at existing files,
  - CLI help starts when dependencies are installed,
  - `npm pack --dry-run` succeeds,
  - root package import exposes library APIs without running the CLI,
  - `@henrikroschmann/cortex/core` and `@henrikroschmann/cortex/tools` are importable.

## Current Boundary

The package has runtime integrity tests for declared exports and packaging behavior. It does not yet implement package signing, provenance attestations, or a broader supply-chain policy.

## Known Gaps

- No package signing.
- No provenance attestation.
- No automated Markdown link check in CI.
- No generated API reference from exports.

## Recommended Next Steps

1. Add CI enforcement for package dry-run and import checks.
2. Add Markdown link checking to CI.
3. Document supported Node and .NET toolchain expectations.
4. Consider package provenance/signing after runtime boundaries stabilize.
