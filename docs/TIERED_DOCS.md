---
status: current
since: 0.2.0
stability: stable
---

# Cortex Documentation Tiers

This document explains the three-tier documentation structure for Cortex.

## Overview

Cortex documentation is organized into four tiers to make it clear what is shipped, what is experimental, what is planned, and what is obsolete.

```
docs/
├── current/         — Shipped and production-ready features
├── preview/         — Working features but not yet guaranteed stable
├── target/          — Future architecture and planned features
├── deprecated/      — Features being phased out or removed
└── TIERED_DOCS.md   — This file
```

---

## Tier: Current (Shipped & Stable)

**Status:** `status: current`

Features in this tier are:
- **Implemented and tested** in released versions
- **Documented and supported** for production use
- **Stable** — breaking changes require deprecation period
- **Recommended** for all new development

### Examples

- `docs/current/analyzing-repositories.md` — cortex analyze
- `docs/current/trace-impact.md` — cortex trace-impact
- `docs/current/compliance-checks.md` — cortex compliance check (v1)

### Migration Path

Features typically graduate to **current** after:
1. Implemented and tested in 2+ releases
2. No reported regressions
3. Community adoption and feedback
4. Stable API surface

---

## Tier: Preview (Experimental)

**Status:** `status: preview`

Features in this tier are:
- **Working but not guaranteed** to be stable
- **Subject to breaking changes** without notice
- **Feedback encouraged** — help shape the API
- **Use at your own risk** in critical paths

### Examples

- `docs/preview/feature-plan-v2.md` — cortex feature plan with slices
- `docs/preview/compliance-detectors-v2.md` — cortex compliance run-all
- `docs/preview/pattern-package-v2.md` — cortex pattern extract --target-service
- `docs/preview/blueprint-to-tasks.md` — cortex service blueprint --generate-tasks

### Migration Path

Features typically graduate to **preview** after:
1. Basic implementation is complete
2. Core workflows are validated
3. Documented for early adopters

Features typically graduate **from preview to current** after:
1. 2 minor releases with no reported issues
2. Adoption by 3+ external projects
3. Community consensus on API stability
4. Zero "known issues" in tracker

---

## Tier: Target (Future Architecture)

**Status:** `status: target`

Features in this tier are:
- **Designed but not implemented** yet
- **Announced direction** for roadmap
- **Subject to change** based on learnings
- **For planning purposes** only

### Examples

- `docs/target/mcp-server-integration.md` — Full MCP stdio runtime
- `docs/target/autonomous-patch-generation.md` — Automatic code patch creation
- `docs/target/continuous-compliance-monitoring.md` — CI/CD gate enforcement
- `docs/target/distributed-session-execution.md` — Multi-step approval workflows

### Migration Path

Features in this tier typically move to **preview** when:
1. Spike investigation completed
2. Design document approved
3. Implementation branch created
4. Initial working prototype

---

## Tier: Deprecated (Phasing Out)

**Status:** `status: deprecated`  
**Until:** `until: 0.3.0` (example)

Features in this tier are:
- **Still working** but scheduled for removal
- **No longer recommended** for new code
- **Replacement available** (or coming)
- **Removal date** specified in frontmatter

### Examples

- Legacy context tier selection (use tier routing instead)
- Old signature extraction (use new graph facts instead)

### Migration Path

Deprecated features:
1. Get a major version warning in logs
2. Removed in next major version
3. Replacement documented in deprecation notice

---

## Frontmatter Standard

All documentation files should include:

```markdown
---
status: current | preview | target | deprecated
since: 0.1.0
until: 0.3.0 (only for deprecated)
stability: stable | experimental | deprecated
---

# Feature Title

...content...
```

### Fields

| Field | Values | Purpose |
|-------|--------|---------|
| `status` | `current`, `preview`, `target`, `deprecated` | Tier classification |
| `since` | version like `0.1.0` | First version with this feature |
| `until` | version like `0.3.0` | Target removal version (deprecated only) |
| `stability` | `stable`, `experimental`, `deprecated` | Risk level |

---

## Usage Examples

### Finding Documentation by Stability

**"Show me only production-ready features"**
```
docs/current/
```

**"What's new and experimental?"**
```
docs/preview/
```

**"Where is the project heading?"**
```
docs/target/
```

**"What should I migrate away from?"**
```
docs/deprecated/
```

---

## Contributing Documentation

When adding new documentation:

1. **Choose the right tier:**
   - Implement feature → put in `docs/preview/`
   - Production release → move to `docs/current/`
   - Design only → put in `docs/target/`

2. **Add frontmatter:**
   ```markdown
   ---
   status: preview
   since: 0.2.0
   stability: experimental
   ---
   ```

3. **Link from main README only if `current`**
   - Preview features get linked from `docs/preview/README.md`
   - Target gets linked from `docs/target/README.md`

---

## Version Numbering

Cortex uses semantic versioning:

- **Major (0.x.0)** — Major features or breaking changes
- **Minor (0.1.x)** — New features (preview → current)
- **Patch (0.1.1)** — Bug fixes

### Example Timeline

| Version | What Happens |
|---------|--------------|
| 0.1.0 | Initial release with core features (current) |
| 0.1.1 | Bug fixes to current features |
| 0.2.0 | Feature-plan v2 promoted to current (previously preview) |
| 0.2.1 | Blueprint-to-tasks still preview, feedback incorporated |
| 0.3.0 | Remove v1 compliance detection, promote v2 to current |

---

## FAQ

**Q: When should I use preview features in production?**  
A: Only if you're willing to adapt to breaking changes. Recommend treating preview as "vendor-specific extension."

**Q: How do I request a feature move from preview to current?**  
A: Open an issue with "ready for stable: feature-x" and provide evidence of 2+ releases of stability.

**Q: Can I propose a target feature?**  
A: Yes! Open an issue with "target: feature-name" and design document. Architecture decisions welcome at all tiers.

**Q: What if I find a bug in a deprecated feature?**  
A: Report it, but it won't be fixed. Use the replacement instead.

---

## See Also

- [Main README](../README.md) — Top-level overview
- [Current Features](./current/README.md) — Stable operations
- [Preview Features](./preview/README.md) — Experimental workflows
- [Target Architecture](./target/README.md) — Roadmap and design
