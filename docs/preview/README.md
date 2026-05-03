---
status: preview
since: 0.2.0
stability: experimental
---

# Preview Features

This folder contains experimental features that are working but not yet stable.

⚠️ **Warning:** These features may change significantly in future releases. Use at your own risk and provide feedback to help us improve.

## Available Preview Features

### proposal lifecycle, patch validation, and memory refresh

Local human-in-the-loop workflows for evidence-first proposals, bounded verification, patch validation, and file-backed approved memory.

```bash
cortex proposal approve-scope <proposal-id>
cortex proposal verify <proposal-id> --capability <file>
cortex proposal approve-plan <proposal-id>
cortex patch validate --proposal <proposal-id> --diff <file> --capability <file>
cortex memory refresh --graph <dir> --memory <dir>
```

**Status:** These commands enforce local lifecycle and artifact checks, but they are not a production review system. They do not provide signed identity, PR merge gates, multi-approver policy, or universal tool/shell enforcement.

### feature plan v2 (with slices)

Enhanced feature planning with implementation slices, contract risk analysis, and test gap identification.

```bash
cortex feature plan <task> --target <service> [--no-slices]
```

**New in v2:**
- Implementation slices for iterative delivery
- Contract risk analysis (high/medium/low)
- Test gap identification per layer
- Reference pattern mappings
- ADR/NFR documentation proposals
- File-level rollback strategies
- Manual review gates for architecture decisions

⚠️ **Status:** The slice structure and format may change. Feedback welcome.

Canonical runtime tests: `test/architecture-intelligence.test.js`.

### compliance detectors v2 (with registry)

Comprehensive compliance detection with weighted confidence scoring.

```bash
cortex compliance list-detectors [--category <name>]
cortex compliance run-detector --detector <id> --facts <file>
cortex compliance run-all [--facts <file>] [--category <name>]
```

**New in v2:**
- 11 detectors across 4 categories (Security, Resilience, Architecture, Data)
- Weighted confidence scoring
- Evidence-based determination
- Category filtering
- Detailed confidence breakdown per detector

**Categories:**
- SECURITY: API auth, tenant filtering, BFF/DB isolation
- RESILIENCE: Event publishing, consumer idempotency, timeouts
- ARCHITECTURE: Service/UI separation, patterns, feature flags
- DATA: Event publishing with outbox

⚠️ **Status:** Detector list and scoring weights may evolve. Feedback on precision/recall welcome.

`cortex compliance check` now routes ADR/NFR detector IDs through the same v2 registry. Detector results remain review triggers unless extractor evidence is strong enough to prove a condition.

Canonical runtime tests: `test/architecture-intelligence.test.js` and `test/trust-upgrade.test.js`.

### pattern package v2 (with templates)

Pattern extraction with template generation and role mapping for new services.

```bash
cortex pattern extract --source-service <name> [--target-service <name>]
```

**New in v2:**
- Template file generation with `{{Variable}}` placeholders
- Role-to-file responsibility mapping
- Required interface identification
- Test coverage requirements per role
- Architecture contract checks
- Executable blueprint generation

⚠️ **Status:** Template syntax and variable naming conventions subject to change. Community input appreciated.

Canonical runtime tests: `test/architecture-intelligence.test.js`.

### blueprint-to-tasks (with execution plan)

Generate executable task lists from service blueprints.

```bash
cortex service blueprint --name <service> --from-pattern <file> [--generate-tasks]
```

**New in v2:**
- Task list generation from blueprints
- Task dependencies and ordering
- Complexity estimation per task
- Verification steps
- Template variable guidance
- Estimated delivery slices

⚠️ **Status:** Task structure and dependency resolution still being refined. Try it out and share feedback!

Canonical runtime tests: `test/architecture-intelligence.test.js`.

### evaluation harness

Golden task runner for measuring Cortex behavior against small fixture suites.

```bash
cortex eval run --suite <dir> --out .cortex/eval/results.json
```

**Status:** The harness is intended for regression and evidence-quality tracking. Metrics and fixture format may evolve.

---

## Feedback & Roadmap

These features are in active development. Help us improve by:

1. **Trying them out** on real projects
2. **Reporting issues** with reproduction steps
3. **Suggesting improvements** on API design
4. **Sharing results** of your experience

### Expected Graduation to Stable

| Feature | Target Version | Criteria |
|---------|----------------|----------|
| Proposal lifecycle / patch validation / memory refresh | 0.3.0 | Review workflow hardening + patch validator coverage |
| Feature plan v2 | 0.3.0 | 2 releases + community feedback |
| Compliance v2 | 0.3.0 | Precision validation + detector tuning |
| Pattern package v2 | 0.4.0 | Template testing + real service examples |
| Blueprint-to-tasks | 0.4.0 | Task execution validation |
| Evaluation harness | 0.3.0 | Golden suite coverage across core workflows |

---

## Getting Started with Preview Features

1. Read the feature-specific documentation
2. Run examples from the `examples/` directory
3. Report issues or feedback via GitHub
4. Be prepared for breaking changes

---

## Stability Policy

Preview features follow these rules:

- **API changes:** Possible in minor releases (0.2.0 → 0.2.1)
- **Data format changes:** Possible in minor releases
- **Output schema changes:** Possible, non-breaking when feasible
- **Deprecation:** 1 release notice before removal
- **Support:** Community support, not guaranteed SLA

---

## See Also

- [Current (Stable) Features](../current/)
- [Target Architecture](../target/)
- [Documentation Tier System](../TIERED_DOCS.md)
