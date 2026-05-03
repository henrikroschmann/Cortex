# Hardened Proposal, Verification, Capability, And Memory Gates

## Implemented Scope

- Proposal artifacts now start at `pending_scope`.
- Scope approval, verification, plan approval, rejection, and memory acceptance are enforced as ordered lifecycle transitions.
- Verification requires `verification:execute` capability and respects `constraints.shell` and `constraints.allowed_commands`.
- Memory accept/reject/invalidate require `memory:write` capability.
- Memory acceptance requires approved proposal state, explicit approved decision, `memory_update_allowed: true`, and verification status `pass`.
- Memory review reports `review_due`, `current`, `invalid_review_after`, `not_scheduled`, and `invalidated` entries.
- Memory accept/reject/invalidate/review write audit records.

## Runtime Interfaces

```bash
cortex proposal approve-scope <proposalId> --proposals .cortex/proposals
cortex proposal verify <proposalId> --proposals .cortex/proposals --capability cap.json
cortex proposal approve-plan <proposalId> --proposals .cortex/proposals
cortex proposal reject <proposalId> --proposals .cortex/proposals

cortex memory accept <proposalId> --proposals .cortex/proposals --memory .cortex/memory --capability cap.json
cortex memory reject <proposalId> --proposals .cortex/proposals --memory .cortex/memory --capability cap.json
cortex memory invalidate <entryId> --memory .cortex/memory --capability cap.json
cortex memory review --memory .cortex/memory
```

## Remaining Future Work

- Integrate lifecycle approvals with PR/review systems.
- Add patch mutation enforcement before proposed diffs reach review.
- Add background or CI scheduling for memory review dates.
- Expand capability enforcement to every tool invocation, shell command, generated tool, and MCP operation.
- Add richer reviewer identity and multi-approval policies for sensitive scopes.
