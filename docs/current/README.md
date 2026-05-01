---
status: current
since: 0.1.0
stability: stable
---

# Current Cortex Features

This folder contains documentation for production-ready, shipped features.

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

### compliance check (v1)

Check repository compliance against architecture contracts.

```bash
cortex compliance check [--facts <file>] [--contracts <dir>]
```

- Validates API security requirements
- Checks data isolation contracts
- Verifies event handling patterns
- Reports violations with evidence

[Full documentation](./compliance-checks.md)

### feature plan (v1)

Generate implementation plans for features.

```bash
cortex feature plan <task> --target <service> [--graph <dir>] [--compliance <file>]
```

- Analyzes affected services
- Identifies test gaps
- Maps reference patterns
- Generates rollback strategy

[Full documentation](./feature-planning.md)

---

## Getting Started

1. **Initialize a project:** Run `cortex analyze` on your repository
2. **Understand your architecture:** Review the generated graph
3. **Plan changes:** Use `cortex feature plan` for implementation planning
4. **Check compliance:** Run `cortex compliance check` before deployment
5. **Impact analysis:** Use `cortex trace-impact` for blast radius assessment

---

## API Reference

See individual command documentation for detailed parameter references and examples.

---

## Support

- **Questions?** Open an issue on GitHub
- **Found a bug?** Report it with reproduction steps
- **Have feedback?** We'd love to hear from you!
