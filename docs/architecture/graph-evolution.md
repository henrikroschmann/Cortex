# Graph Evolution

## Current graph

The current graph supports:

- nodes,
- edges,
- indexes,
- manifest,
- validation,
- impact traversal,
- confidence normalization.

## Current limitation

The graph is strongest for file/symbol containment and import/dependency relations.

Richer semantic edge types exist conceptually, but generation depends on extractor quality.

## Target edge types

Recommended edge types:

- contains,
- imports,
- depends_on,
- calls,
- publishes,
- subscribes,
- reads,
- writes,
- handles,
- tests,
- configures,
- owns,
- exposes,
- consumes_contract.

## Rule

Do not generate semantic edges unless grounded by extractor evidence.

Every semantic edge should include:

```json
{
  "source": "res:symbol:A",
  "target": "res:symbol:B",
  "type": "calls",
  "confidence": 0.86,
  "evidence": [
    {
      "type": "syntax",
      "file": "src/A.cs",
      "range": "L42-L44"
    }
  ]
}
```

## Next graph milestone

Add one high-value semantic edge family first.

Recommended first choice for event-driven systems:

```txt
publishes / subscribes / handles
```

This directly improves trace-impact for async architecture.
