# Implemented vs Target Architecture

Runtime source of truth: package `@henrikroschmann/cortex` v0.1.5, `src/cli.mjs`, `src/index.mjs`, `src/core`, `src/tools`, and tests under `test/`.

## Implemented

| Capability | Runtime evidence |
|---|---|
| Node.js package and CLI | `package.json`, `cli/index.js`, `src/cli.mjs` |
| ESM package exports | `src/index.mjs`, `src/core/index.js`, `src/tools/index.js`, `test/package-integrity.test.js` |
| Repository analysis pipeline | `src/lib/analyze-repo.js`, `test/analyze-smoke.test.js`, `test/analyze-repo-remote.test.js` |
| `.cortex` artifact generation | `src/lib/analyze-repo.js` |
| RepoMix full/compressed packs and skip mode | `src/lib/analyze-repo.js`, `test/analyze-smoke.test.js` |
| C# and JS/TS signature extraction hooks | `src/tools/ast-csharp`, `src/tools/ast-ts` |
| Facts, entrypoints, relations, semantic index, architecture summary | `src/tools/facts`, `src/tools/entrypoints`, `src/tools/relations`, `src/tools/semantic-index`, `src/tools/architecture` |
| Resource graph generation, loading, indexes, validation | `src/core/graph`, `test/graph-validation.test.js`, `test/graph-indexes.test.js` |
| Trace-impact traversal | `src/tools/trace-impact/index.js`, `test/trace-impact.test.js` |
| Runtime capability report | `cortex capabilities`, `src/core/capabilities-report.js` |
| Heuristic context tier selection | `src/core/task-routing.js`, `src/tools/context-select` |
| Capability token validation and deny-by-default authorizer | `src/core/capability-authorizer.js`, `test/capability-context.test.js` |
| Capability-gated context packs | `src/core/context-pack.js`, `cortex context`, `test/capability-context.test.js` |
| Authorization audit log entries | `src/core/context-pack.js`, `docs/schema/authorization-audit-entry.schema.json` |
| Skill listing/routing/get APIs and CLI | `src/core/task-orchestrator.js`, `src/skills`, `test/skills-routing.test.js` |
| Preview MCP server and MCP smoke coverage | `src/mcp-server`, `test/mcp-smoke.test.js` |
| Tier budget metadata and local-LLM guidance | `src/core/context/budget-profile.js`, `src/tools/manifest`, `src/mcp-server/load-context.js`, `test/mcp/load-context-budget.test.js` |
| Proposal verification execution and reviewer evidence packets | `src/core/proposals/proposal.js`, `src/mcp-server/tools/proposal-tools.js`, `src/mcp-server/tools/workflow-tools.js`, `test/core/proposals/proposal.test.js` |
| Runtime schema contract tests for preview artifacts | `test/schema-contracts.test.js` |

## Partially Implemented

| Capability | Current boundary |
|---|---|
| Capability-oriented control plane | Context read, proposal operation, verification, memory write, and patch validation checks exist. Universal tool, shell, MCP, generated tool, and patch apply enforcement is not implemented. |
| Evidence-first proposals | `cortex propose` creates skeletons, evidence, assumptions, trace-impact, policy context, and proposal directories. It does not create or apply patches. |
| Proposal lifecycle | Request, context, evidence, verification-plan, verification-result, review-evidence, approval, and memory-update files are generated. Scope approval, verification execution, plan approval, rejection, and memory acceptance are lifecycle-gated. Review-system routing and merge gates are not implemented. |
| Human-approved memory | `memory accept/reject/list/invalidate/review` can persist JSONL records after lifecycle approval and passing verification. This is still a file-backed preview, not a hardened memory service. |
| Scoped memory in context packs | Approved memory can be included when scoped and authorized. Invalidated and refreshed stale memory is excluded with warnings. There is no background scheduler or memory service. |
| Policy and verification | Policy context, verification execution, normalized verification results, review evidence packets, and capability gates exist for context, proposal, verification, and memory write paths. There is no production policy engine enforcing every tool or patch operation. |
| Multi-language analysis | C# and JS/TS paths exist. Extraction quality depends on language/tool support and repository shape. |
| Architecture facts v2 | `.cortex/graph/facts.json` normalizes architectural claims. It is now consumed by graph/compliance/feature/blueprint previews, but extractor coverage is still expanding. |
| Detector-backed compliance | `cortex compliance check` routes ADR/NFR detector IDs through the v2 detector registry. Markdown-only contracts still produce manual-review `unknown` results. |
| Feature planning | `cortex feature plan` emits feature-plan artifacts from graph/facts/patterns/compliance and unified detector results, but does not apply code changes. |
| Service blueprints | `cortex service blueprint` emits plan-only implementation sections and confidence; it does not scaffold code. |
| Patch validation | `cortex patch validate` checks supplied diffs against proposal scope and capability constraints. Cortex still does not generate or apply patches. |
| Evaluation harness | `cortex eval run` executes JSON golden task suites and reports pass/fail metrics. Suite coverage is still early. |

## Planned / Target Architecture

- Production MCP server runtime.
- End-to-end autonomous execution with bounded capabilities.
- Patch generation and application after validated proposed diffs reach review.
- Human approval workflow integrated with review systems.
- Production-grade durable memory with review dates and invalidation.
- Spec-first generated tool lifecycle with sandboxing, tests, approval, activation, and rollback.
- Capability enforcement for every context read, tool invocation, shell command, mutation, generated tool, and memory write.
- Larger golden-task regression suite with precision/recall benchmarks.
- Runtime incident ingestion for logs, traces, metrics, payloads, and deployment metadata.

## Known Gaps

- `docs/Cortex Current Version Deep Analysis.md` is currently deleted in the working tree, so it could not be used as a source of truth.
- Existing documentation contained stale v0.0.6 and v0.1.1 current-state claims; runtime version is v0.1.5.
- Schemas cover both runtime-used preview artifacts and target-only concepts. See [../schema/README.md](../schema/README.md).
- Playbooks are guidance and skill documentation, not proof that the runtime executes those workflows end to end.

## Recommended Next Steps

1. Add automated Markdown link checks to CI.
2. Add a CLI command that reports runtime capability coverage from code.
3. Integrate proposal lifecycle with review systems and merge gates.
4. Extend memory review from file-backed CLI reports to scheduled lifecycle management.
5. Expand golden eval suites across TS, C#, compliance, feature planning, and patch validation.
