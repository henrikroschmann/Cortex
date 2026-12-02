# Graph quality follow-up

C# public-member syntax extraction cannot resolve cross-file calls, private members, overloads or interface dispatch. The graph generator now skips ambiguous/unindexed source or target IDs, scopes local matching to one declaration, labels remaining matches as naming heuristics, reports invocation coverage, and drops dangling edges with an explicit count. Zero dangling edges is structural integrity, not complete dependency coverage. A semantic C# analyzer is still needed.

TypeScript feature-flag candidates require a recognized flag API name and key-shaped first argument, not arbitrary strings. This intentionally trades recall for precision; these are still syntactic candidates, not verified runtime configuration.

Discovery v2 uses acronym-aware whole identifiers and identifier components, inverse-document-frequency weighting, one representative exact graph ID per file, stable tie-breaking, explicit matching file count and the existing byte-based response budget. It is not BM25, source-content search or semantic retrieval.

Compact impact aggregates repeated diagnostics, reports count and distinguishes unknown risk when no paths are discovered. An empty trace is never evidence of safe change. Existing snapshots must be regenerated to apply graph-extraction changes. Synthetic regression cases only.
