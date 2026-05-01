# Tool Generation

## Current state

Tool generation is target architecture. It is not yet implemented as a full lifecycle.

## Purpose

Cortex should eventually generate deterministic repo-specific tools that improve future repository analysis.

## Safe lifecycle

```txt
need detected
  -> tool specification
  -> human review
  -> sandbox implementation
  -> deterministic tests
  -> verification
  -> human approval
  -> tool registry
```

## Best first tool category

Graph enrichment tools.

Examples:

- C# call-edge extractor,
- TypeScript export/import edge enhancer,
- NATS publisher/subscriber extractor,
- database table read/write extractor,
- test-to-symbol mapper.

## Tool specification example

```json
{
  "tool_id": "tool:csharp-message-flow-indexer",
  "purpose": "Extract command/event publishers and consumers from C# code",
  "inputs": ["src/**/*.cs"],
  "outputs": [".cortex/artifacts/message-flow.json"],
  "requires_capabilities": [
    {
      "operation": "read",
      "resources": ["src/**/*.cs"]
    },
    {
      "operation": "write_artifact",
      "resources": [".cortex/artifacts/message-flow.json"]
    }
  ],
  "constraints": {
    "network": "deny",
    "shell": "deny",
    "max_runtime_seconds": 120
  },
  "tests_required": true,
  "approval_required": true
}
```
