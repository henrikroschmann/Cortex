# Changelog

## 2026-05-07 - v0.1.5 verification hardening

### Changed

- Bumped package metadata from `0.1.4` to `0.1.5`.
- Added executed proposal verification with normalized `verification-result.json` artifacts.
- Added generated `review-evidence.json` packets for reviewer-facing proposal summaries.
- Extended proposal, workflow, and session MCP surfaces to expose verification and review summaries directly.
- Updated current-state and roadmap docs to describe `v0.1.5` as a verification-hardening release.

### Boundary

`v0.1.5` is still a preview runtime line for proposal lifecycle, bounded verification execution, review evidence, MCP integration, and local-inference guidance. Cortex remains a repo-intelligence and workflow-control layer, not a complete autonomous runtime or embedded model host.

## 2026-05-07 - v0.1.4 documentation and package alignment

### Changed

- Bumped package metadata from `0.1.3` to `0.1.4`.
- Updated the preview MCP server version string to `0.1.4`.
- Re-aligned the top-level README, docs index, current-state docs, and roadmap to the current `@henrikroschmann/cortex` v0.1.4 runtime boundary.
- Added current-runtime documentation coverage for preview MCP integration and tier budget metadata for local-LLM workflows.
- Corrected MCP wording in the README from "production-ready" to preview status so it matches the current implemented-vs-target boundary.

### Boundary

`v0.1.4` is still a preview runtime line for MCP integration, proposal lifecycle, memory review, and local-inference guidance.

## 2026-05-01 - v0.1.1 documentation alignment

### Changed

- Re-aligned documentation with the current `@henrikroschmann/cortex` v0.1.1 runtime boundary.
- Rewrote current-state docs around implemented, partially implemented, and planned capabilities.
- Rebuilt architecture docs to describe the staged system from repository analyzer through target tool generation.
- Updated ADR statuses for capability control plane, human-approved memory, evidence-first proposals, and spec-first tool generation.
- Refreshed doctrine to remove stale current-version claims and keep principles timeless.
- Normalized the required playbook set and added missing evidence-first playbooks.
- Added prompt docs for architecture compliance, service relationship mapping, and event contract archaeology.
- Added schema status labeling in `docs/schema/README.md`.
- Repaired `docs/README.md`, which contained pasted stale fragments.
- Updated roadmap and source mapping docs from stale v0.0.6 current-state language to v0.1.1.
