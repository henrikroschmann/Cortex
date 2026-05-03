---
status: current
since: 0.1.0
stability: stable
---

# Current Cortex Features

This folder contains stable, shipped behavior. Preview workflows that produce useful artifacts but still require human review are documented under `docs/preview`.

## Available Commands

### analyze

Analyze a repository's architecture using graph intelligence.

```bash
cortex analyze [--graph <dir>] [--out <file>]
```

- Builds a dependency graph of your codebase
- Identifies architectural patterns and layers
- Detects potential issues and hotspots
- Outputs structured JSON for further analysis

[Full documentation](./analyzing-repositories.md)

### trace-impact

Trace the impact of a code change across services.

```bash
cortex trace-impact <target> [--graph <dir>]
```

- Shows what services are affected by a change
- Calculates blast radius
- Identifies compliance contracts at risk
- Recommends review gates

[Full documentation](./trace-impact.md)

---

## Getting Started

1. **Initialize a project:** Run `cortex analyze` on your repository
2. **Understand your architecture:** Review the generated graph
3. **Impact analysis:** Use `cortex trace-impact` for blast radius assessment
4. **Preview workflows:** Use `docs/preview` for compliance, feature planning, proposal lifecycle, memory, patch validation, and evaluation harness commands

---

## API Reference

See individual command documentation for detailed parameter references and examples.

---

## Support

- **Questions?** Open an issue on GitHub
- **Found a bug?** Report it with reproduction steps
- **Have feedback?** We'd love to hear from you!
