# Graph Evolution

## Status

Implemented foundation; partially implemented semantic richness.

## Current Graph

The current graph supports:

- node and edge files,
- generated indexes,
- manifest lifecycle metadata,
- validation,
- impact traversal,
- confidence normalization.

Runtime artifacts:

- `.cortex/graph/nodes.json`
- `.cortex/graph/edges.json`
- `.cortex/graph/indexes.json`
- `.cortex/graph/manifest.json`

## Current Limits

The graph is strongest for file/symbol containment and lightweight dependency relations. Richer semantic relationships depend on extractor quality and repository language support.

## Implemented Edge Types

The current graph schema defines:

- `calls`
- `publishes`
- `subscribes`
- `reads`
- `writes`
- `contains`
- `imports`

Trace-impact traverses `calls`, `publishes`, `subscribes`, `reads`, `writes`, and `imports`.

## Target Evolution

Future graph enrichment should add better evidence for:

- event publishers and subscribers,
- data read/write ownership,
- test-to-symbol relationships,
- deployment and runtime dependencies,
- API and event contract consumers,
- architectural ownership boundaries.

## Rule

Do not generate semantic edges unless they are grounded by extractor evidence or clearly labeled lower-confidence heuristic evidence.
