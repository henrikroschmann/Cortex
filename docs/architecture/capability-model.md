# Capability Model

## Status

Partially implemented.

## Purpose

The capability model turns repository intelligence into controlled authority. Agents should receive explicit, scoped, revocable capabilities rather than ambient repository access.

Capability question:

```txt
Who may do what, to which resource, under which constraints, with what proof?
```

## Current Runtime Mapping

| Concept | Status | Runtime artifact |
|---|---|---|
| Capability token | Implemented | `docs/schema/capability-token.schema.json`, `loadCapabilityToken` |
| Token validation | Implemented | `validateCapabilityToken` |
| Deny-by-default authorization | Implemented | `createCapabilityAuthorizer` |
| Denied path handling | Implemented | `constraints.denied_paths` |
| Context read authorization | Implemented for context packs | `buildContextPack` |
| Proposal operation authorization | Implemented for `trace_impact` and `propose_patch` | `createProposalSkeleton` |
| Audit log | Implemented for context packs | `authorization-audit.jsonl` |
| Tool invocation enforcement | Planned | no universal runtime gate |
| Patch mutation enforcement | Planned | no patch engine |
| MCP enforcement | Planned | no production MCP server surface |

## Resource Identity

Current resource identity is grounded in graph outputs:

- files and symbols in `graph/nodes.json`,
- relationships in `graph/edges.json`,
- lookup maps in `graph/indexes.json`,
- freshness in `graph/manifest.json`,
- impact scope in trace-impact output.

## Current Operation Examples

The runtime currently checks operations such as:

- `read` for context pack inclusion,
- `trace_impact` for proposal generation,
- `propose_patch` for proposal generation.

Target operations include `modify_file`, `run_test`, `run_build`, `create_tool_spec`, `create_generated_tool`, `propose_memory_update`, and `open_pr`, but these are not universally enforced in v0.1.1.

## Boundary

Capability-gated context exists in runtime and should be documented as implemented for context packs. Production-grade capability enforcement across all runtime behavior remains target architecture.
