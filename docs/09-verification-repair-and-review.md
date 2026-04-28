# Verification Repair And Review

## Purpose

Verification normalizes validation results, classifies failures, and routes sessions into repair when needed. The workflow ends with documentation and review nodes so implemented changes include validation evidence and residual risk reporting.

## User-Facing Entry Points

CLI:

- `cortex session verify <sessionId> <resultJson>`
- `cortex session submit <sessionId> verify <resultJson>`

MCP:

- `run_verification`
- `submit_node_result`
- `get_validation_profile`

Task brief modes:

- `cortex fix` and MCP `mode=fix` include diagnostic hints.

## How It Works

Validation profiles are defined in `core/workflow-constants.js`:

- `fast`: quick compile, smoke, or focused checks.
- `repo_default`: common repository validation path.
- `review`: review-oriented validation and static checks.
- `full`: exhaustive validation when confidence or risk requires it.

`core/verification.js` normalizes raw verification results into:

- `profile`
- `success`
- `classification`
- `summary`
- `evidence`
- `commands`
- `verifiedAtUtc`

Failure classification checks explicit classifications first, then summary text:

- policy violation
- build or syntax error
- test failure
- lint or style
- environment or tooling
- likely flaky
- insufficient context

When the `verify` node fails, the task sequencer activates the `repair` node. When repair completes, verification is reactivated. Successful verification allows the workflow to proceed to docs and review.

`fix` mode also adds diagnostic hints based on the task text. Examples include retry/timeouts, auth failures, messaging, observability, and database/query issues.

## Data/Files Produced

Verification data is stored in:

- the `verify` node result in `session.json`.
- `validationSummary[]` in the session.
- `events.jsonl` entries such as `validation_passed` or `validation_failed`.
- SQLite history rows when enabled.

The docs and review nodes expect structured outputs:

- docs touched and whether Mermaid was updated.
- final summary and residual risks.

## Important Code Paths

- `cortex/cortex/core/verification.js`: validation profiles, classification, and normalization.
- `cortex/cortex/core/workflow-constants.js`: validation profile definitions.
- `cortex/cortex/core/tasks/task-sequencer.js`: repair routing and verification reactivation.
- `cortex/cortex/core/session/session.js`: `runVerification`, verification result handling, docs/review completion.
- `cortex/cortex/core/execution-briefs.js`: mode-specific diagnostic hints and documentation requirements.
- `cortex/cortex/test/unit/verification.test.js`: verification behavior coverage.

## Constraints And Gaps

- cortex records verification outcomes but does not run validation commands itself in the session API.
- Command hints are suggestions for the external executor.
- Classification depends on structured fields and summary text, so vague summaries may classify as environment/tooling.
- Documentation and review nodes define expected workflow outputs; external agents still perform the actual writing and summarization.
