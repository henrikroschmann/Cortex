# Operations Notes

The `new-completion-flow` flag is active and supports the normal completion path.

The `review-service-requests` flag controls a synchronous request from the work-item service to the review service.

The `legacy-sync-enabled` and `legacy-sync-endpoint` settings are retained only for migration rollback notes. No runtime code reads them.

The `experimental-audit` flag is intentionally present as a low-confidence cleanup case: it is named by code, but the feature is disabled in configuration.

Known observability gaps:

- The review projection subscriber handles `WorkItemCompleted` without emitting a structured log.
- There is no metric for review request latency, projection lag, retry attempts, or dead-letter count.
- The synchronous review request path logs failures, but the event-consumer path does not.
