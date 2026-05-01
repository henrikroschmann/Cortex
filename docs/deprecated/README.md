---
status: deprecated
since: 0.1.0
until: 0.3.0
stability: deprecated
---

# Deprecated Features

This folder contains features that are being phased out or removed.

⚠️ **Warning:** These features are no longer recommended and will be removed in a future version. Please migrate to the recommended replacements.

## Deprecation Schedule

| Feature | Deprecated In | Removed In | Replacement |
|---------|---------------|------------|-------------|
| Compliance v1 (check) | 0.2.0 | 0.3.0 | [Compliance v2 detectors](../preview/compliance-detectors-v2.md) |
| Feature plan v1 | 0.2.0 | 0.3.0 | [Feature plan v2 with slices](../preview/feature-plan-v2.md) |
| Pattern extraction (v1) | 0.2.0 | 0.4.0 | [Pattern package v2 with templates](../preview/pattern-package-v2.md) |

---

## Compliance Checks v1

**Deprecated:** 0.2.0  
**Removed:** 0.3.0  
**Replacement:** [Compliance Detectors v2](../preview/compliance-detectors-v2.md)

### What's changing?

Old command:
```bash
cortex compliance check --facts <file> --contracts <dir>
```

New command:
```bash
cortex compliance run-all --facts <file>
```

### Why?

- v1 was contract-centric; v2 is detector-centric
- v2 provides confidence scoring and evidence trails
- v2 supports filtering by category
- v2 detects patterns without requiring explicit contracts

### Migration steps

1. Run `cortex compliance run-all --facts facts.json`
2. Compare output with old compliance check results
3. Update your CI/CD pipeline to use new command
4. Provide feedback if detectors need tuning

[Migration Guide](./migrate-compliance-v1-to-v2.md)

---

## Feature Plan v1

**Deprecated:** 0.2.0  
**Removed:** 0.3.0  
**Replacement:** [Feature Plan v2 with Slices](../preview/feature-plan-v2.md)

### What's changing?

Old command:
```bash
cortex feature plan --task "add review workflow" --target review-service
```

New command:
```bash
cortex feature plan --task "add review workflow" --target review-service --slices
```

### Why?

- v1 gave flat file lists; v2 provides iterative slices
- v2 includes contract risk analysis
- v2 maps test gaps per layer
- v2 generates rollback strategies
- v2 identifies manual review gates

### Migration steps

1. Update scripts to remove `--no-slices` if present (slices are default in v2)
2. Parse new slice structure from output
3. Integrate risk analysis into planning
4. Update documentation to reference new contract checks

[Migration Guide](./migrate-feature-plan-v1-to-v2.md)

---

## Pattern Extraction v1

**Deprecated:** 0.2.0  
**Removed:** 0.4.0  
**Replacement:** [Pattern Package v2 with Templates](../preview/pattern-package-v2.md)

### What's changing?

Old command:
```bash
cortex pattern extract --source-service order-service
```

New command:
```bash
cortex pattern extract --source-service order-service --target-service review-service
```

### Why?

- v1 extracted patterns as reference; v2 generates executable templates
- v2 creates role-to-file mappings
- v2 identifies required interfaces and tests
- v2 links to architecture compliance checks
- v2 enables blueprint-to-tasks workflow

### Migration steps

1. Update patterns extracted from v1 (they're still usable)
2. For new patterns, add `--target-service` parameter
3. Use new templateFiles and roleMappings in blueprints
4. Migrate to blueprint-to-tasks for code generation

[Migration Guide](./migrate-pattern-v1-to-v2.md)

---

## Legacy Context Tier Selection

**Deprecated:** 0.1.2  
**Removed:** 0.2.0  
**Replacement:** Tier routing via graph analysis

### What's changing?

Old flag:
```bash
cortex analyze --tier critical
```

Removed. Tiers are now automatically determined by:
- Service criticality from graph facts
- Compliance contract annotations
- High-risk pattern detection

### Why?

- Manual tier selection was error-prone
- Automated detection is more reliable
- Tiers now update when architecture changes

---

## FAQ: Deprecation & Migration

**Q: When will v1 stop working?**  
A: v1 commands are supported through the version shown in "Removed In." After that, they're deleted.

**Q: Can I stay on an old version?**  
A: Yes, but you miss bug fixes and new features. We recommend upgrading within 2 releases.

**Q: Will v1 output still work with v2 commands?**  
A: Partially. Some v1 output is accepted as input to v2, but new features require v2 output.

**Q: How do I report issues with deprecated features?**  
A: Open an issue, but fix/enhancement PRs are not accepted. Use the replacement feature instead.

**Q: What if I depend on a deprecated feature?**  
A: Let us know by opening an issue! We want to understand the use case before removing it.

---

## Support for Deprecated Features

- **Bugs:** Not fixed unless they affect new features
- **Features:** No new features for deprecated components
- **Documentation:** Kept for migration reference only
- **Community:** You can maintain your own fork if needed

---

## Complete Migration Timeline

```
Version 0.1.x
├── compliance v1 ✅ (current)
├── feature plan v1 ✅ (current)
└── pattern extract v1 ✅ (current)

Version 0.2.x
├── compliance v1 ⚠️ (deprecated, remove in 0.3)
├── compliance v2 ✨ (preview)
├── feature plan v1 ⚠️ (deprecated, remove in 0.3)
├── feature plan v2 ✨ (preview)
├── pattern v1 ⚠️ (deprecated, remove in 0.4)
└── pattern v2 ✨ (preview)

Version 0.3.x
├── compliance v2 ✅ (current, v1 removed)
├── feature plan v2 ✅ (current, v1 removed)
├── pattern v1 ⚠️ (deprecated, remove in 0.4)
└── pattern v2 ✨ (preview)

Version 0.4.x
├── compliance v2 ✅ (current)
├── feature plan v2 ✅ (current)
├── pattern v2 ✅ (current, v1 removed)
└── blueprint-to-tasks ✨ (preview)
```

---

## Migration Guides

- [Compliance v1 → v2](./migrate-compliance-v1-to-v2.md)
- [Feature Plan v1 → v2](./migrate-feature-plan-v1-to-v2.md)
- [Pattern v1 → v2](./migrate-pattern-v1-to-v2.md)

---

## See Also

- [Current (Stable) Features](../current/)
- [Preview Features](../preview/)
- [Documentation Tier System](../TIERED_DOCS.md)
