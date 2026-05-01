# Local LLM Runtime Options

## Status

Research note, not canonical runtime contract.

## Current recommendation

Do not make Cortex architecture depend on a specific model or hardware target.

Model/runtime choices should be benchmarked against Cortex workflows:

- extraction,
- planning,
- evidence summarization,
- proposal skeleton generation,
- review assistance.

## Architecture priority

Prefer:

1. deterministic repo facts,
2. graph quality,
3. scoped context,
4. capabilities,
5. verification,
6. human trust,
7. model choice.

## Hardware principle

Use existing 3090 infrastructure to prove the workflow before buying additional hardware.

Upgrade only when measured bottlenecks show that context size, concurrency, or model class is the limiting factor.
