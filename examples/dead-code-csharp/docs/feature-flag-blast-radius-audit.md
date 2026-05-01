# Feature Flag Blast Radius Audit

This document records the investigation performed with Cortex for:

`Map feature flag blast radius for the project found in examples/dead-code-csharp`

## Cortex Workflow

1. Tried the installed Cortex CLI:

   ```bash
   cortex skills route "Map feature flag blast radius for the project found in examples/dead-code-csharp" --repo /home/henrik/code/Cortex/examples/dead-code-csharp --mode plan
   ```

   The binary was not available on `PATH`, so the repo-local CLI fallback was used.

2. Routed the task through the repo-local Cortex CLI:

   ```bash
   node cli/index.js skills route "Map feature flag blast radius for the project found in examples/dead-code-csharp" --repo /home/henrik/code/Cortex/examples/dead-code-csharp --mode plan
   ```

   Cortex selected `feature-flag-blast-radius-audit`.

3. Loaded the selected Cortex skill and tier-2 navigation context:

   ```bash
   node cli/index.js skills get feature-flag-blast-radius-audit --task "Map feature flag blast radius for the project found in examples/dead-code-csharp" --repo /home/henrik/code/Cortex/examples/dead-code-csharp --mode plan
   ```

4. Searched for feature flag names and flag-like configuration across the sample:

   ```bash
   rg -n "flag|feature|toggle|enabled|disabled|Enable|Use|Review|Dead|Legacy|Beta|Experimental" examples/dead-code-csharp
   ```

5. Checked graph symbols for traceable targets and traced the main completion path:

   ```bash
   node cli/index.js trace-impact "csharp:DeadCodeSample.Domain.WorkItemService.Complete" --graph /home/henrik/code/Cortex/examples/dead-code-csharp/.cortex/graph --direction both --max-depth 4
   ```

6. Traced the isolated experimental audit type:

   ```bash
   node cli/index.js trace-impact "csharp:DeadCodeSample.Infrastructure.ExperimentalAuditTrail" --graph /home/henrik/code/Cortex/examples/dead-code-csharp/.cortex/graph --direction both --max-depth 4
   ```

## Evidence Reviewed

- `.cortex/manifest.json`
- `.cortex/repo_architecture.md`
- `.cortex/repo_entrypoints.json`
- `.cortex/repo_facts.json`
- `.cortex/repo_index.json`
- `.cortex/graph/nodes.json`
- `.cortex/graph/edges.json`
- `Program.cs`
- `appsettings.json`
- `scenarios/WorkItemCompletionScenario.cs`
- `src/Domain/WorkItemService.cs`
- `src/Api/WorkItemController.cs`
- `src/ReviewService/ReviewRequestClient.cs`
- `src/ReviewService/ReviewIntakeController.cs`
- `src/ReviewService/ReviewProjectionSubscriber.cs`
- `src/Events/EventPublisher.cs`
- `src/Infrastructure/ExperimentalAuditTrail.cs`
- `docs/operations.md`

## Flag Inventory

| Flag | Evidence | Blast radius |
| --- | --- | --- |
| `new-completion-flow` | Configured in `Program.cs`, `appsettings.json`, and `WorkItemCompletionScenario.cs`; checked in `WorkItemService.Complete`. | Controls whether `WorkItemCompleted` is published after a work item is completed. Disabling it preserves state changes but suppresses the event-driven review projection path. |
| `review-service-requests` | Configured in `Program.cs`, `appsettings.json`, and `WorkItemCompletionScenario.cs`; checked in `WorkItemService.Complete`. | Controls the synchronous request from `WorkItemService` to `ReviewRequestClient`, then to `ReviewIntakeController` and `ReviewInbox`. |
| `legacy-sync-enabled` | Configured as disabled in `Program.cs` and `appsettings.json`; checked in `WorkItemService.Complete`. | Low runtime blast radius. When enabled it logs `legacy-sync.skipped`; no external sync call was found. |
| `experimental-audit` | Configured as disabled in `Program.cs` and `appsettings.json`; referenced by `ExperimentalAuditTrail`. | Dormant and isolated. Cortex found no impact edges from `ExperimentalAuditTrail`. |
| `notify-review-service` | Present in `appsettings.json`. | No code references found during the scan. Treat as orphan configuration unless an external consumer exists. |

## Impact Summary

The main runtime decision point is `WorkItemService.Complete`. Cortex traced it as medium risk because it is the shared completion path for persisted state, completion events, synchronous review requests, and rollback logging.

```mermaid
flowchart TD
    Controller[WorkItemController.Complete] --> Service[WorkItemService.Complete]
    Service --> Save[Save completed work item]
    Service --> NewCompletion{new-completion-flow}
    NewCompletion -->|enabled| Event[Publish WorkItemCompleted]
    Event --> Projection[ReviewProjectionSubscriber.Handle]
    Projection --> InboxA[ReviewInbox.Add completion-event]
    Service --> ReviewFlag{review-service-requests}
    ReviewFlag -->|enabled| Client[ReviewRequestClient.RequestReview]
    Client --> Intake[ReviewIntakeController.PostReviewRequest]
    Intake --> InboxB[ReviewInbox.Add sync-request]
    Service --> LegacyFlag{legacy-sync-enabled}
    LegacyFlag -->|enabled| LegacyLog[Log legacy-sync.skipped]
```

## Findings

- `new-completion-flow` affects the event-driven review path, not the core state transition.
- `review-service-requests` affects the synchronous review-service path and its request/failure logging.
- When both `new-completion-flow` and `review-service-requests` are enabled, review intake can be reached through both the event projection path and the synchronous request path.
- `legacy-sync-enabled` is read at runtime, but only logs a rollback placeholder.
- `experimental-audit` is a low-confidence cleanup candidate because it is configured and named in code, but has no graph impact edges.
- `notify-review-service` appears to be config-only.
- `docs/operations.md` says no runtime code reads `legacy-sync-enabled`, but `WorkItemService.Complete` does read it. The statement is only accurate for `legacy-sync-endpoint`.

## Validation Guidance

- Run the sample with `new-completion-flow` disabled and confirm completion still persists while no `WorkItemCompleted` event is published.
- Run the sample with `review-service-requests` disabled and confirm the synchronous review request is skipped.
- Run with both active and inspect review inbox behavior for duplicate review-intake paths.
- Add or run a cleanup check for config-only flags, especially `notify-review-service`.
- Update `docs/operations.md` to clarify that `legacy-sync-enabled` is read but only logs a rollback placeholder.
