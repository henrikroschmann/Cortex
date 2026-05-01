# Implemented vs Target Architecture

## Current implementation

| Area | Current v0.0.6 state |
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
| Authorization audit log | Implemented for context reads |
| Evidence-first proposal skeleton | Implemented |
| Policy helpers | Implemented as helper-level metadata |
| Verification helpers | Implemented as normalization/classification |
| Schemas | Implemented as design/runtime contracts depending on area |

## Target architecture

| Area | Target state |
|---|---|
| Capability enforcement | Every context/tool/mutation action checked |
| Proposal lifecycle | Plan → patch/tool/test proposal → evidence → verification → review |
| Human approval | Required before merge, memory, tool activation |
| Memory | Durable only from approved/rejected outcomes |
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
| L5 | Proposal + verification lifecycle | Partial: evidence-first proposal skeletons |
| L6 | Human-approved memory | Planned |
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

The implemented authority surface is intentionally narrow: context reads are enforced, while tool use, patches, memory writes, and generated tool activation remain target architecture.
