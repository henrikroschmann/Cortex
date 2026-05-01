# Enforcement Points

## Status

Partially implemented.

## Implemented Enforcement

| Enforcement point | Status | Runtime evidence |
|---|---|---|
| Capability token required for context reads | Implemented | `buildContextPack`, `test/capability-context.test.js` |
| Expired token denial | Implemented | `validateCapabilityToken` |
| Denied path exclusion | Implemented | `createCapabilityAuthorizer` |
| Context authorization audit log | Implemented | `authorization-audit.jsonl` |
| Proposal `trace_impact` authorization | Implemented | `createProposalSkeleton` |
| Proposal `propose_patch` authorization | Implemented | `createProposalSkeleton` |
| Memory accept requires approved proposal file | Implemented preview | `acceptMemory` |

## Target Enforcement

Before full control-plane claims are valid, Cortex still needs runtime enforcement for:

- every artifact read,
- every tool invocation,
- every patch mutation,
- every verification command,
- every shell/network operation,
- every generated tool spec and activation,
- every MCP operation,
- every durable memory write and invalidation update.

## Deny-by-default Rule

If Cortex cannot prove access is allowed, it must deny access and record why.

## Recommended Implementation Order

1. Extend artifact-reference authorization from metadata to actual reads.
2. Add patch scope enforcement.
3. Add verification command allowlists.
4. Gate all tool invocations.
5. Harden memory writes and invalidation.
6. Add generated tool activation enforcement.
7. Expose the enforced surface through a production MCP server.
