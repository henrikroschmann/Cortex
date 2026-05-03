# Dead Code C# Example

This project is a deliberately small C# repository for several Cortex playbooks.

It includes live code, likely-removable code, feature flags, cross-service request/event flow, a golden-path document, and intentional observability gaps.

Run it with:

```bash
dotnet run --project examples/dead-code-csharp/DeadCodeSample.csproj
```

Analyze it with Cortex:

```bash
node cli/index.js analyze examples/dead-code-csharp \
  --out examples/dead-code-csharp/.cortex \
  --no-install \
  --skip-repomix

node cli/index.js skills route "Identify dead code in this C# project" \
  --repo examples/dead-code-csharp \
  --mode plan
```

Use Cortex from Cline:

```bash
node cli/index.js analyze examples/dead-code-csharp \
  --out examples/dead-code-csharp/.cortex \
  --no-install \
  --skip-repomix

node cli/index.js context "analyze architecture of examples/dead-code-csharp" \
  --graph examples/dead-code-csharp/.cortex/graph \
  --capability examples/dead-code-csharp/.cortex/capabilities/cline-architect.json \
  --out examples/dead-code-csharp/.cortex/context/architecture-context.json

node cli/index.js trace-impact "csharp:DeadCodeSample.Domain.WorkItemService" \
  --graph examples/dead-code-csharp/.cortex/graph \
  --direction both \
  --max-depth 4
```

See `docs/cline-cortex-architecture-workflow.md` for the full Cline-safe command sequence and the common capability-token pitfalls.

Other useful prompts:

```bash
node cli/index.js skills route "Map feature flag blast radius for review-service-requests" \
  --repo examples/dead-code-csharp \
  --mode plan

node cli/index.js skills route "Extract the golden path for work item completion" \
  --repo examples/dead-code-csharp \
  --mode plan

node cli/index.js skills route "Review observability readiness for the work item completion workflow" \
  --repo examples/dead-code-csharp \
  --mode plan

node cli/index.js skills route "Map service relationships between WorkItemService and ReviewService" \
  --repo examples/dead-code-csharp \
  --mode plan
```

Expected seeded findings:

- High confidence: `LegacyCsvExporter`, `AbandonedNotificationGateway`, and `WorkItemStore.FindByLegacyExternalId`.
- Medium confidence: `LegacyWorkItemDto` and the `LegacyOwnerId` / `DeprecatedPriority` request fields.
- Low confidence: `ExperimentalAuditTrail`, because it is guarded by a feature flag and may represent dormant planned behavior.
- Feature flag blast radius: `new-completion-flow`, `review-service-requests`, `legacy-sync-enabled`, and `experimental-audit`.
- Golden path: `docs/golden-path-work-item-completion.md` and `scenarios/WorkItemCompletionScenario.cs`.
- Observability gaps: `ReviewProjectionSubscriber` lacks logging, metrics, retry visibility, and dead-letter visibility.
- Service relationship mapping: `WorkItemService` publishes `WorkItemCompleted` and sends review requests to `ReviewIntakeController`.
- Config and docs references: `legacy-sync-enabled`, `legacy-sync-endpoint`, `review-service-requests`, `review-service.base-url`, and `experimental-audit`.

The project builds without external packages so it can be used in offline Cortex test runs.
