# Implemented vs Target Architecture

## Current implementation

| Area | Current workspace state |
|---|---|
| CLI | Implemented |
| Repository analysis | Implemented |
| `.cortex` artifact generation | Implemented |
| RepoMix packs | Implemented |
| C# extraction | Implemented/partial, based on file presence and extractor support |
| TypeScript/JavaScript extraction | Implemented/partial |
| Signature merge | Implemented |
| Facts, entrypoints, relations | Implemented |
| Semantic index | Implemented |
| Architecture summary | Implemented |
| Resource graph | Implemented |
| Graph validation | Implemented |
| Trace-impact | Implemented |
| Context tier selection | Implemented/heuristic |
| Capability token loading | Implemented |
| Context read authorization | Implemented for context pack generation |
| Capability-gated context pack | Implemented |
| Authorization audit log | Implemented for context reads with stable denial codes and context correlation ids |
| Evidence-first proposal skeleton | Implemented |
| Proposal operation authorization | Implemented for `trace_impact` and `propose_patch` |
| Proposal lifecycle directory output | Preview implemented |
| Human approval stubs | Preview implemented |
| Proposed memory updates | Preview implemented |
| Human-approved memory accept/reject/list | Preview implemented |
| Scoped approved memory in context packs | Preview implemented |
| Policy helpers | Implemented as helper-level metadata |
| Verification helpers | Implemented as normalization/classification |
| Schemas | Runtime-aligned contracts for current preview artifacts |

## Target architecture

| Area | Target state |
|---|---|
| Capability enforcement | Every context/tool/mutation action checked |
| Proposal lifecycle | Patch/tool/test proposal execution and verification-to-review automation |
| Human approval | Required before merge and tool activation; preview exists for memory approval |
| Memory | Production hardening beyond approved-memory preview |
| Tool generation | Spec-first, sandboxed, verified, approved |
| MCP | Working server with tool list and capability-aware operations |
| Evaluation | Golden-task suite and regression measurements |
| Policy | Deny-by-default runtime gate, not only metadata |

## Maturity ladder

| Level | Name | Status |
|---|---|---|
| L0 | Repo pack generator | Implemented |
| L1 | AST/signature/fact extraction | Implemented/partial |
| L2 | Resource graph + trace impact | Implemented |
| L3 | Context tier selection | Implemented/heuristic |
| L4 | Capability-gated context | Implemented for context packs |
| L5 | Proposal + verification lifecycle | Preview: evidence-first proposal directories and verification plans |
| L6 | Human-approved memory | Preview: accept/reject/list and scoped context inclusion |
| L7 | MCP agent runtime | Planned/unverified |
| L8 | Tool generation lifecycle | Planned |

## Immediate interpretation

Cortex already has the sensory system:

- observe,
- extract,
- summarize,
- graph,
- trace impact.

The current major evolution is the authority system:

- capabilities,
- policies,
- enforcement,
- proposals,
- approvals,
- memory.

The implemented authority surface is still intentionally bounded: context reads and proposal operations are enforced, approved-memory writes require human approval, while general tool use, patch mutation enforcement, MCP runtime enforcement, and generated tool activation remain target architecture.
