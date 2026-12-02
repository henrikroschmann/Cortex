# Operational intelligence P0

Compact trace-impact mode keeps exact graph IDs, a shallow ranked selection, bounded edge examinations and explicit omission counts. The legacy result shape is retained, except impacts are deduplicated and traversal metadata is additive. Ranking prefers shortest discovered path, then confidence and stable ID. A bounded traversal may miss a stronger or riskier alternative path; observed risk is not a complete assessment. Index loading and graph validation still scale with full graph size. Limits apply to traversal and compact serialization, not a process memory sandbox.

```sh
cortex context discover "UploadFeatureEnabled flag" --repo . --max-results 10 --budget 1200
cortex trace-impact "actual-graph-id" --strict --compact --direction reverse --max-depth 2 --max-results 20 --budget-tokens 2000
```

Discovery is lexical matching against existing node names and paths, not semantic retrieval or configuration-flow extraction. Empty results mean no match in the analyzed coverage, not absence. The compact response is budgeted using the existing 4-byte/token estimate; exact model tokens depend on tokenizer and host envelope. Manifest self-size is finalized before publication, including dirty-worktree provenance. Budgeted plan warnings distinguish selected context from the full tier. Standalone token ledger/report generated during analysis remains a prepublication estimate. All new tests use synthetic data.
