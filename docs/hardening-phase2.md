# Cortex hardening — phase 2

Cortex owns repository intelligence and evidence. External harnesses own general engineering workflows. The four legacy workflow skill IDs remain available, but delegate generic planning, debugging, refactoring and review to the harness. Their source text shrank from 13,889 to 5,998 characters; this is not a measured token benchmark.

## Contracts and safeguards

- TypeScript direct identifier calls resolve against declarations, including aliased imports. Unsupported dispatch is counted rather than invented. Coverage is not recall.
- Verification evidence binds the Git subject, approved scope and plan. Policy and output digests are recorded. These are local integrity checks, not signed attestations, a sandbox, or proof against a malicious process with write access. Ignored dependencies and execution environment are not fully bound. Old unbound verification results cannot authorize new memory promotion.
- Capability checks require explicit shell permission and command allowlists for verification. Existing local capability tokens are not a trusted security boundary.
- Analysis uses a single-writer lock, atomic manifest replacement and graph-generation/digest checks in supported readers. Interrupted analysis is unavailable until recovered; verify that no writer is active before removing a stale lock and rebuilding. This does not provide immutable historical snapshots or atomicity across arbitrary readers.
- Memory retrieval is bounded lexical scoring after authorization and scope filtering, not semantic embedding search.
- Local profiles: local-96k and local-175k, with output and tool reserves.

## Evaluation

`cortex eval calibrate predictions.json` accepts records containing id, subject, probability (0–1), predictedAt, outcome (true, false, or null), and for settled outcomes observedAt and evidenceRef. It reports Brier score and reliability buckets. Record predictions before observing outcomes; the evaluator cannot independently prove this or validate referenced evidence.

`cortex eval graph-accuracy edges.json` accepts expected and actual arrays of {type, from, to} edges and reports precision, recall and mismatches against the supplied oracle. Supply independent fixtures and filter to the edge kinds under evaluation. An empty denominator yields null. The TypeScript regression fixture checks known calls and unresolved cases; broad multi-language benchmarks remain necessary.

## Remaining work

- Dependency-aware incremental analysis with per-language invalidation and full-build equivalence tests; do not restore unsafe partial resume.
- Wider graph oracles, including C#, Python and dynamic dispatch limitations.
- Optional local semantic retrieval evaluated against lexical baseline.
- Immutable snapshots and cross-process trust/authorization where required.
- Prediction calibration across real engineering tasks rather than synthetic unit cases.

The complete repository suite passed 110/110 on revision 74b6f095fa20ef756843724e0a965a32ef3eaa80 (GitHub Actions run 46830725066), before snapshot and calibration additions. Later revisions require their own CI evidence.
