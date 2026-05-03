---
status: current
since: 0.1.1
stability: stable
---

# Repository Structure

Cortex keeps public entrypoints stable while internal code is grouped by runtime responsibility.

Local validation examples stay in the repository but are excluded from npm packages.

## Public Compatibility Rules

- Keep the CLI binary at `cli/index.js`.
- Keep package exports in `package.json` stable: `.`, `./core`, `./tools`, and `./lib`.
- Keep `.cortex` generated artifact names and layout stable unless a manifest migration exists.
- Keep `src/core/*.js` compatibility shims for moved modules that tests or downstream users may import directly.

## Source Layout

```txt
build/
  scripts/
src/
  cli/
    program.js
    commands/
  core/
    capabilities/
    compliance/
    context/
    evaluation/
    graph/
    memory/
    patterns/
    planning/
    proposals/
    ui/
  lib/
  tools/
  skills/
```

`build/scripts/` contains repository build and packaging helpers, not runtime source.

The feature-area folders own implementation. Top-level files under `src/core/*.js` should normally be compatibility barrels that re-export the feature-area module.

## Test Layout

Tests mirror behavior rather than implementation details:

```txt
test/
  cli/
  core/
    capabilities/
    compliance/
    context/
    graph/
    memory/
    proposals/
    ui/
  integration/
  fixtures/
```

Root-level fixtures that only support tests belong under `test/fixtures/`.

## Examples Layout

```txt
examples/
  task-service/
  dead-code-csharp/
```

Examples are local validation projects for Cortex development and playbooks. They are not shipped in npm packages.

## Documentation Layout

The documentation tier directories remain the stable navigation model. Large collections, such as playbooks, may be grouped by workflow domain, but tier folders and generated artifact documentation should keep existing links valid.
