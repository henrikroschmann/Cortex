# Schema Status

Schemas in this directory are contracts for runtime artifacts, preview artifacts, or target architecture concepts. A schema file is not proof that a capability is implemented; runtime code and tests are the source of truth.

## Runtime-used

These schemas are validated by `test/schema-contracts.test.js` against artifacts produced by current runtime modules:

- [graph-node.schema.json](graph-node.schema.json)
- [graph-edge.schema.json](graph-edge.schema.json)
- [graph-indexes.schema.json](graph-indexes.schema.json)
- [graph-manifest.schema.json](graph-manifest.schema.json)
- [trace-impact.schema.json](trace-impact.schema.json)
- [context-pack.schema.json](context-pack.schema.json)
- [authorization-audit-entry.schema.json](authorization-audit-entry.schema.json)
- [proposal.schema.json](proposal.schema.json)
- [proposal-request.schema.json](proposal-request.schema.json)
- [proposal-evidence.schema.json](proposal-evidence.schema.json)
- [proposal-verification.schema.json](proposal-verification.schema.json)
- [approval.schema.json](approval.schema.json)
- [memory-update-proposed.schema.json](memory-update-proposed.schema.json)
- [memory-entry.schema.json](memory-entry.schema.json)
- [rejected-memory-record.schema.json](rejected-memory-record.schema.json)
- [memory-audit-record.schema.json](memory-audit-record.schema.json)

## Runtime input contracts

These describe accepted input or helper contracts used by current runtime code:

- [capability-token.schema.json](capability-token.schema.json)

## Target-only / draft

These describe target architecture concepts or helper shapes. They should not be described as fully enforced runtime contracts unless code and tests are added:

- [resource-node.schema.json](resource-node.schema.json)
- [operation.schema.json](operation.schema.json)
- [policy.schema.json](policy.schema.json)
- [verification.schema.json](verification.schema.json)
- [evidence.schema.json](evidence.schema.json)
- [authorization-decision.schema.json](authorization-decision.schema.json)
- [authorization-denial.schema.json](authorization-denial.schema.json)

## Rules

- Do not rename runtime-used schemas without updating tests and runtime references.
- Do not claim target-only schemas are enforced by the runtime.
- Prefer adding tests before promoting a draft schema to runtime-used.
