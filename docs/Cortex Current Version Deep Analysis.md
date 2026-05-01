# Cortex Current Version Deep Analysis

## Scope

Analyzed uploaded `Cortex.zip`.

Observed package state:

| Field | Observed value |
|---|---|
| Package | `@cortex/cortex` |
| Version | `0.0.6` |
| Runtime target | Node.js `>=18.0.0` |
| Package type | ESM package, `"type": "module"` |
| Main CLI binary | `cortex` → `cli/index.js` |
| Current center | analyzer + graph + trace-impact + capability-gated context + proposal skeletons |
| Test result after installing dependencies | 24 tests passing, 0 failing |
| Package dry-run | succeeds |
| MCP binary | not declared in `package.json` |

## Executive Verdict

This version is materially ahead of the earlier v0.0.3 analysis.

The previous model was:

> analyzer + graph foundation evolving toward capability control plane

The current observed version is closer to:

> analyzer + graph foundation with first capability-gated context and evidence-first proposal workflows already implemented

That is a major step forward.

However, it is not yet a complete control plane. The next risk is no longer “is the idea real?” The next risk is **API/package correctness, runtime/documentation alignment, and turning skeleton workflows into enforceable product flows**.

## What Is Implemented Now

Implemented in current version:

- `cortex analyze`
- `cortex trace-impact`
- `cortex context`
- `cortex propose`
- package smoke checks
- graph/index validation
- trace-impact traversal
- capability-token validation
- deny behavior for missing/expired tokens
- context pack generation with audit entries
- evidence-first proposal skeletons
- `npm pack --dry-run`
- package docs and target architecture docs

This means Cortex has crossed an important boundary:

> capability-oriented architecture is no longer purely documentation; a first runtime slice exists.

## Test Results

After installing dependencies, `npm test` produced:

```txt
tests: 24
pass: 24
fail: 0
skipped: 0
```

Covered areas:

- capability-gated context pack behavior,
- graph indexes,
- graph validation,
- package integrity,
- CLI help,
- npm pack dry-run,
- proposal skeleton generation,
- trace-impact traversal.

This is a strong improvement compared to the earlier state with only graph/trace-impact tests.

## Current Maturity Ladder

| Level | Name | Status |
|---|---|---|
| L0 | Repo pack generator | Implemented |
| L1 | AST/signature/fact extraction | Implemented/partial |
| L2 | Resource graph + trace-impact | Implemented |
| L3 | Context tier selection | Implemented |
| L4 | Capability-gated context | Implemented as first runtime slice |
| L5 | Evidence-first proposal skeleton | Implemented as first runtime slice |
| L6 | Full proposal lifecycle | Partial/planned |
| L7 | Verification execution gate | Helper-level/partial |
| L8 | Human-approved durable memory | Planned/partial older modules exist |
| L9 | MCP runtime | Not active package surface |
| L10 | Tool generation lifecycle | Planned |

## Strong Parts

### 1. The CLI shape is now coherent

Commands currently visible in help:

```bash
cortex analyze <repoPath>
cortex trace-impact <symbol>
cortex context <task>
cortex propose <task>
```

This is good. It creates a clean progression:

```txt
analyze -> trace-impact -> context -> propose
```

That is exactly the right shape for a capability-oriented repo intelligence system.

### 2. Capability-gated context exists

`src/core/context-pack.js` now builds context packs and checks nodes through `createCapabilityAuthorizer`.

The important implemented behavior:

- no token → deny reads,
- expired token → deny reads,
- denied paths → excluded under `denied_by_policy`,
- included nodes produce files/symbols/graph node ids/edge ids,
- audit log is written.

This is not full control-plane enforcement, but it is the correct first enforcement point.

### 3. Proposal skeletons use graph evidence

`src/core/proposal.js` creates an evidence-first proposal skeleton using:

- graph target node,
- trace-impact result,
- graph manifest,
- verification plan from capability token.

That is exactly the right bridge from graph intelligence into engineering workflow.

### 4. Trace-impact has useful semantic ambition

Trace-impact handles:

- direct call traversal,
- reverse traversal,
- publish/subscribe flow,
- async/cross-boundary flags,
- stale graph penalty,
- strict stale/dirty refusal,
- required context tiers,
- risk classification.

This is one of the strongest product surfaces in the repo.

### 5. Package publishing is better than before

Earlier concern: missing `mcp-server`, `skills`, and `scripts` package paths.

Current package has improved:

- no `cortex-mcp` binary is declared,
- `files` includes `cli`, `src`, `docs`, package metadata,
- `npm pack --dry-run` succeeds.

That is a meaningful improvement.

## Critical Issues

## 1. Root package export is dangerous

`package.json` exports:

```json
{
  ".": {
    "import": "./src/index.mjs",
    "require": "./src/index.js"
  }
}
```

But `src/index.mjs` is the CLI program. It imports Commander and calls `program.parse()`.

That means importing the package root behaves like running the CLI.

Observed behavior after dependencies were installed:

```txt
import('@cortex/cortex')
```

prints CLI help and exits non-zero.

Similarly:

```txt
require('@cortex/cortex')
```

returns an empty object and then the CLI path still executes asynchronously.

This is a serious package API bug.

### Why it matters

Consumers expect:

```js
import { analyzeRepo } from "@cortex/cortex";
```

to import library APIs.

Instead, root import executes CLI behavior.

### Fix

Create a real library root:

```txt
src/index.mjs       -> library exports
src/cli.mjs         -> CLI program
cli/index.js        -> import("../src/cli.mjs")
```

Suggested package exports:

```json
{
  ".": {
    "import": "./src/index.mjs",
    "require": "./dist/index.cjs"
  },
  "./lib": "./src/lib/analyze-repo.js",
  "./core": "./src/core/index.js",
  "./tools": "./src/tools/index.js"
}
```

If CJS is not actually supported, remove the `require` condition for now rather than pretending.

### Severity

High.

This should be fixed before publishing beyond experimental users.

---

## 2. Version drift inside docs

Package version is `0.0.6`.

Several docs still refer to `v0.0.3` or `0.0.3`.

This is now stale because the runtime has moved forward. In particular, the docs should no longer say capability context and proposal skeletons are only future target architecture. They are now partially implemented.

### Fix

Update docs to say:

```txt
As of v0.0.6:
- analyzer and graph foundation: implemented
- capability-gated context: initial runtime implementation
- evidence-first proposal skeleton: initial runtime implementation
- full proposal lifecycle: planned
- human-approved durable memory: planned
- MCP production runtime: planned
- tool-generation lifecycle: planned
```

### Severity

Medium-high.

The code has moved faster than the docs.

---

## 3. README has broken links

README references:

```txt
docs/subagent-orchestration.md
docs/measuring-context-size.md
prompts/subagent-coordinator.prompt.md
```

These files were not present in the uploaded repo.

### Fix

Either:

1. add those files, or
2. remove that section from README.

### Severity

Medium.

Broken docs links hurt trust, especially in a tool about repo intelligence.

---

## 4. CJS support is not real

The package declares:

```json
"require": "./src/index.js"
```

But the package has:

```json
"type": "module"
```

and `src/index.js` uses dynamic `import()` and behaves as a CLI forwarder.

It is not a CommonJS library entrypoint.

### Fix

Options:

A. ESM-only package:

```json
"exports": {
  ".": "./src/index.mjs"
}
```

B. Real dual package:

```txt
src/index.mjs
dist/index.cjs
```

For now, ESM-only is simpler and more honest.

### Severity

High if you intend library consumption.

---

## 5. `cortex analyze` still lacks smoke coverage

Tests cover package integrity, graph, trace-impact, context, and proposal.

But there is no visible fixture test for the full `cortex analyze` pipeline.

This remains one of the biggest correctness gaps.

### Needed tests

Add fixture repos:

```txt
test/fixtures/simple-ts/
test/fixtures/simple-csharp/
test/fixtures/mixed/
```

Test:

```bash
node cli/index.js analyze test/fixtures/simple-ts --out <tmp> --no-install
```

Then assert expected artifacts:

```txt
manifest.json
repo_signatures_ts.json
repo_signatures_all.json
repo_facts.json
repo_entrypoints.json
repo_relations.json
repo_index.json
repo_architecture.md
graph/nodes.json
graph/edges.json
graph/indexes.json
graph/manifest.json
```

### Challenge

The RepoMix dependency makes full analysis harder to test. Consider adding:

```txt
--skip-repomix
```

or dependency injection for pack generation.

### Severity

High.

The main product command is still less tested than its subcomponents.

---

## 6. Auto-install behavior is risky

`ensureRepomix` attempts global installation:

```txt
npm install -g repomix
```

That is surprising behavior for a CLI library.

The README says `cortex analyze` falls back to `npx --yes repomix`, but the code uses `npx repomix` in the pipeline and `npm install -g repomix` in `ensureRepomix`.

### Risks

- global mutation,
- CI unpredictability,
- corporate environment failure,
- no-network failure,
- user trust issue.

### Fix

Prefer:

```txt
npx --yes repomix
```

or make global installation opt-in:

```bash
cortex analyze . --install-tools
```

Default should be non-mutating.

### Severity

Medium-high.

---

## 7. Context pack includes artifact refs without authorization

`context-pack.js` authorizes graph nodes, but `artifactRefs(graphDir)` includes a fixed list of artifact paths:

```txt
manifest.json
repo_architecture.md
repo_facts.json
repo_entrypoints.json
repo_relations.json
repo_index.json
repo_signatures_all.json
graph/nodes.json
graph/edges.json
graph/indexes.json
graph/manifest.json
```

These artifact references are included even if capability grants would not allow all underlying information.

Currently these are references, not content. That is lower risk. But if a downstream agent automatically reads those artifact paths, the capability boundary is weakened.

### Fix

Either:

1. authorize artifact refs too, or
2. mark artifact refs as `available_if_authorized`, or
3. include only artifact refs needed by included nodes.

### Severity

Medium now, high later if agents automatically hydrate artifacts.

---

## 8. Capability authorizer is useful but too primitive for future needs

Current behavior is a good first slice:

- validates required token fields,
- checks expiry,
- actor match,
- denied path patterns,
- grant operation/resource match.

Missing for a stronger control plane:

- signature verification,
- issuer trust,
- token id replay protection,
- `nbf` / not-before,
- operation constraints beyond path,
- command allowlist,
- network allowlist,
- max diff/files enforcement,
- approval-state checks,
- policy layering beyond token constraints,
- audit correlation id,
- reason codes as stable enums.

### Fix

Keep current authorizer but rename its scope mentally:

> capability authorizer v1 — resource/path read gate

Do not treat it as complete security enforcement yet.

### Severity

Medium.

---

## 9. Proposal skeleton does not authorize proposal operation

`createProposalSkeleton` loads a capability token and uses its `verification_required`, but it does not appear to authorize:

```txt
operation: propose_patch
target resource: target symbol
```

The graph trace can run without ensuring the actor has `trace_impact` or `propose_patch` capability.

### Fix

Before creating a proposal:

```txt
authorize(actor, "trace_impact", target)
authorize(actor, "propose_patch", target or scoped file)
```

If unauthorized, return a policy-blocked proposal skeleton.

### Severity

Medium-high for capability semantics.

---

## 10. Memory modules exist but do not match new memory doctrine

There is existing memory code under:

```txt
src/core/memory/memory-store.js
src/core/history-store.js
```

But it predates or differs from the new human-approved memory model.

For example, memory-store manages:

```txt
repo_memory.json
session_memory.json
case_library
```

This is useful, but it does not yet enforce the new durable memory requirements:

- source proposal,
- human decision,
- verification id,
- review-after date,
- invalidation triggers.

### Fix

Do not delete existing memory code. Wrap it in the new model:

```txt
old session memory -> scratch/session memory
new approved memory -> durable memory
```

### Severity

Medium.

---

## 11. Graph generation makes currentCommit repeatedly

`generateGraph` calls `currentCommit(repoRoot)` repeatedly inside loops while generating nodes.

This is inefficient and can also create inconsistency if repo state changes mid-run.

### Fix

Compute once at function start:

```js
const commit = currentCommit(repoRoot);
```

Use that throughout.

### Severity

Low-medium.

---

## 12. Graph contains member methods directly under file, not type

C# member symbols are created with:

```txt
container: typeId
```

but the `contains` edge is:

```txt
file -> member
```

There is no obvious:

```txt
type -> member
```

That makes file ownership clear, but type containment weaker.

### Fix

Consider adding:

```txt
file -> type
type -> member
```

But validation currently requires symbols to have exactly one incoming `contains` edge. You may need to distinguish:

```txt
contains
declares
owns_file
```

or allow hierarchical contains with file ancestry.

### Severity

Medium for richer impact analysis.

---

## 13. `.gitignore` appears to contain odd null-byte text

Observed near the end:

```txt
.vscode/*
*.zip
```

but displayed with embedded null characters around `.zip`.

### Fix

Rewrite `.gitignore` as clean UTF-8 text.

### Severity

Low.

---

## 14. Documentation still implies docs are generated baseline, but runtime already advanced

Some generated docs describe v0.0.3 migration. The actual package is v0.0.6.

The docs need a second alignment pass.

### Fix

Add:

```txt
docs/current-state/runtime-boundary-v0.0.6.md
```

Then archive or update the v0.0.3 boundary docs.

### Severity

Medium.

## Recommended Next Releases

## Roadmap Alignment

This document is the detailed v0.0.6 analysis. The canonical staged roadmap now lives in:

```txt
docs/roadmap/version-roadmap.md
```

That roadmap should follow the sequence below. If future documentation disagrees, prefer this analysis plus the canonical roadmap over older v0.0.3 migration notes.

## v0.0.7 — Package/API Integrity Release

This should come before more feature work.

Scope:

- split CLI from library root export,
- fix ESM/CJS export honesty,
- update docs from v0.0.3 to v0.0.6,
- remove or add broken README-linked docs,
- add `npm audit` review,
- clean `.gitignore`,
- add package import tests.

Tests:

```txt
import('@cortex/cortex') does not run CLI
import('@cortex/cortex/core') works
import('@cortex/cortex/tools') works
bin cortex --help works
npm pack --dry-run works
```

## v0.0.8 — Analyze Pipeline Smoke Release

Scope:

- fixture repos,
- full analyze smoke tests,
- optional `--skip-repomix`,
- artifact existence assertions,
- graph validation after analyze,
- manifest contract assertions.

## v0.0.9 — Capability Enforcement Tightening

Scope:

- authorize `context` artifact references,
- authorize `propose` operations,
- stable denial reason codes,
- command/network constraints,
- authorization audit correlation id.

## v0.1.0 — Proposal Lifecycle Preview

Scope:

- proposal directory output,
- evidence file,
- verification plan,
- approval stub,
- memory update proposal,
- no durable memory yet.

## v0.1.1 — Human-Approved Memory Preview

Scope:

- approve/reject command,
- durable memory schema,
- review-after/invalidation,
- memory query in context packs.

## Updated Product Positioning

Recommended wording:

> Cortex is a portable repository intelligence generator with graph-based impact analysis, capability-gated context packs, and evidence-first proposal skeletons. It is evolving into a capability-oriented control plane for human-approved AI-assisted software engineering.

Avoid saying:

> Cortex is a complete AI agent runtime.

Not true yet.

Also avoid:

> Cortex is only an analyzer.

That is now underselling it.

## Final Assessment

This version is genuinely promising.

The most important shift is that the capability idea is no longer just in docs. It exists in runtime as context gating and proposal skeletons.

The biggest danger now is not architecture weakness. The biggest danger is **shipping a confusing package surface** where root imports execute the CLI, docs reference stale versions, and README links point to missing files.

Fix package/API integrity first. Then harden full analyze tests. Then tighten capability enforcement.

If you do that, Cortex has a credible path from:

```txt
repo analyzer
```

to:

```txt
capability-oriented AI software engineering control plane
```
