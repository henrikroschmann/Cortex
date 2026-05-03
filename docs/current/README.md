---
status: current
since: 0.1.0
stability: stable
---

# Current Cortex Features

This folder contains stable, shipped behavior. Preview workflows that produce useful artifacts but still require human review are documented under `docs/preview`.

## Available Commands

### analyze

Analyze a repository and write Cortex artifacts under `.cortex/` or another output directory.

```bash
cortex analyze <repoPath> [--out <dir>] [--skip-repomix] [--no-install]
```

- Writes signatures, facts, entrypoints, relations, semantic index, graph files, architecture summary, and manifest.
- Uses RepoMix for full and compressed source packs unless `--skip-repomix` is supplied.
- Supports remote repositories through clone-to-temp behavior.

### trace-impact

Trace the impact of a code change across services.

```bash
cortex trace-impact <symbol> [--graph <dir>] [--direction forward|reverse|both] [--max-depth <n>]
```

- Traverses the generated graph from a file, symbol, event, endpoint, or data node.
- Reports direct and indirect impact, path confidence, and graph freshness warnings.
- Supports strict mode for refusing stale or dirty graph data.

---

## Getting Started

1. **Initialize a project:** Run `cortex analyze` on your repository
2. **Understand your architecture:** Review the generated graph
3. **Impact analysis:** Use `cortex trace-impact` for blast radius assessment
4. **Preview workflows:** Use `docs/preview` for compliance, feature planning, proposal lifecycle, memory, patch validation, and evaluation harness commands

---

## API Reference

Use `cortex <command> --help` for the current CLI option surface.

---

## Support

- **Questions?** Open an issue on GitHub
- **Found a bug?** Report it with reproduction steps
- **Have feedback?** We'd love to hear from you!
