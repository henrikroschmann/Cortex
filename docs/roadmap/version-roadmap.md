# Version Roadmap

Current package baseline:

- Package: `@henrikroschmann/cortex`
- Current version: `0.1.5`
- Current runtime surface: analyzer, graph, normalized architecture facts, trace-impact, capability-gated context packs, evidence-first proposal lifecycle artifacts, bounded proposal verification execution, generated review evidence packets, skill routing, detector-backed compliance preview, feature planning preview, service blueprint preview, human-approved memory preview commands, preview MCP integration, and tier budget metadata for local-LLM workflows.

## Completed Historical Milestones

| Version | Status | Summary |
|---|---|---|
| v0.0.3 | Historical | Documentation refresh around analyzer, graph, and target control-plane direction. |
| v0.0.6 | Historical | Capability-gated context and proposal foundation. |
| v0.0.7 | Implemented in v0.1.1 line | Package/API integrity work. |
| v0.0.8 | Implemented in v0.1.1 line | Analyze pipeline smoke coverage and skip-RepoMix path. |
| v0.0.9 | Implemented in v0.1.1 line | Capability enforcement tightening for context and proposal operations. |
| v0.1.0 | Implemented in v0.1.1 line | Proposal lifecycle directory preview. |
| v0.1.1 | Historical | Human-approved memory preview and skill routing surface. |
| v0.1.4 | Historical | Preview MCP integration and local-LLM budget guidance added to the existing preview runtime line. |
| v0.1.5 | Current | Verification hardening release with executed proposal verification, normalized verification results, review evidence packets, and richer MCP/session review summaries. |

## Next Target Milestones

### v0.1.6 - Verification Baseline And Eval Tightening

Goal: turn the current preview verification flow into a measured baseline with acceptance tasks and stronger review automation.

Expected scope:

- minimal verification-focused eval suite,
- proposal/session benchmark capture,
- escalation guidance validation,
- stronger reviewer packet/reporting consistency.

### v0.1.x - Architecture Intelligence Preview

Goal: make Cortex planning outputs depend on normalized architecture facts and detector-backed evidence.

Expected scope:

- normalized architecture facts v2 under `.cortex/graph/facts.json`,
- detector-backed ADR/NFR compliance preview,
- first-class `cortex feature plan`,
- plan-only service blueprint v2,
- runtime capability reporting.

### v0.2.x - Patch Scope Enforcement

Goal: enforce capability and policy constraints before proposed diffs reach review.

Expected scope:

- max files and diff lines,
- denied path checks,
- required test checks,
- policy-blocked patch output.

### v0.3.x - Hardened Memory

Goal: turn file-backed preview memory into a more reliable reviewed-outcome store.

Expected scope:

- invalidation rules,
- review scheduling,
- conflict detection,
- audit reporting,
- migration path.

### Later - MCP And Generated Tools

Goal: expose a production MCP runtime and spec-first generated tool lifecycle after enforcement is strong enough.

These remain target architecture until runtime code and tests exist.
