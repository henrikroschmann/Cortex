# Evaluation Harness

## Purpose

Cortex needs objective proof that it improves engineering workflows.

## Current test gap

The current tests are useful but narrow. They mainly cover graph index generation, graph validation, and trace-impact behavior.

Missing test coverage:

- full `cortex analyze`,
- CLI packaging,
- RepoMix integration,
- AST extractors,
- fact extraction,
- manifest generation,
- package publishing,
- MCP startup.

## Golden task suite

Create 20–40 tasks across:

- analyze a small TS repo,
- analyze a small C# repo,
- analyze a mixed repo,
- trace impact from a known symbol,
- detect stale graph metadata,
- generate a context pack,
- deny unauthorized context,
- create evidence bundle,
- produce proposal skeleton.

## Engineering metrics

Track:

- analyze runtime,
- artifact count,
- graph node count,
- graph edge count,
- graph validation result,
- trace-impact result quality,
- context pack token estimate,
- denied resource count,
- proposal evidence count,
- test pass/fail.

## Developer metrics

Later track:

- accepted proposals,
- reviewer edits,
- time saved,
- rollback rate,
- repeated usage.
