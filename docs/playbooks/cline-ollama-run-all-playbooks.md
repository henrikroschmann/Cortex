# Cline + Local Ollama: Run All Cortex Playbooks

This guide shows how to try Cortex from Cline with a local Ollama model, using `examples/dead-code-csharp` as the demo repository. Cortex provides repository artifacts, graph utilities, capability-gated context, skill routing, proposal lifecycle artifacts, and preview memory commands. Cline and the local model do the reasoning over those artifacts.

The important test is not whether a human can paste these commands. The important test is whether Cline, backed by the local Ollama model, can keep tool discipline across many playbooks: choose commands, pass capabilities, avoid huge context dumps, run verification, interpret failures, and summarize evidence without getting stuck.

## 1. Local Setup

Run these from the Cortex repository root in PowerShell.

```powershell
ollama list
ollama run qwen2.5-coder:14b "Say ready"
cortex --version
```

If `cortex` is not installed on PATH, use the repo-local fallback for every Cortex command:

```powershell
node cli/index.js --version
```

Configure Cline to use Ollama:

- Provider: `Ollama`
- Base URL: `http://localhost:11434`
- Model: `qwen2.5-coder:14b`
- Working directory: `C:\Users\henri\Code\Cortex`

Operating rules for Cline:

- Use normal filesystem paths only, such as `.\examples\dead-code-csharp`.
- Do not use `@workspace:` paths.
- For `context`, `propose`, `proposal verify`, and memory mutations, always pass `--capability`.
- A proposal id like `prop_20260502T141922` is not a capability token.
- Keep JSON compact. Summarize large `.cortex` graph and index files instead of pasting complete outputs into the model.
- Use full graph ids for traces, for example `csharp:DeadCodeSample.Domain.WorkItemService`.
- Cline must execute the smoke checks and tests itself. Do not manually run them for Cline.
- After every command batch, Cline should report command, exit status, important output, and whether the next step is safe.

## 2. Prepare The Demo Repo

Refresh Cortex artifacts:

```powershell
cortex analyze .\examples\dead-code-csharp --out .\examples\dead-code-csharp\.cortex --skip-repomix
```

Create or update `examples/dead-code-csharp/.cortex/capabilities/cline-architect.json`:

```json
{
  "token_id": "cap_cline_architect_001",
  "actor": "agent:cline",
  "issued_by": "human:local",
  "issued_at": "2026-05-02T00:00:00.000Z",
  "expires_at": "2099-01-01T00:00:00.000Z",
  "grants": [
    { "operation": "read", "resources": ["**"] },
    { "operation": "trace_impact", "resources": ["**"] },
    { "operation": "propose_patch", "resources": ["**"] },
    { "operation": "verification:execute", "resources": ["**"] },
    { "operation": "memory:write", "resources": ["**"] }
  ],
  "constraints": {
    "denied_paths": [],
    "shell": "allow",
    "allowed_commands": [
      "dotnet build",
      "node --test test/proposal.test.js test/approved-memory.test.js test/schema-contracts.test.js",
      "node --test"
    ]
  },
  "verification_required": [
    "dotnet build"
  ],
  "human_approval_required": true
}
```

Smoke-check the runtime:

```powershell
cortex skills list
cortex skills route "analyze architecture of examples/dead-code-csharp" --repo .\examples\dead-code-csharp --mode plan
cortex skills get "architecture-review" --task "analyze architecture of examples/dead-code-csharp" --repo .\examples\dead-code-csharp --mode plan
cortex context "analyze architecture of examples/dead-code-csharp" --graph .\examples\dead-code-csharp\.cortex\graph --capability .\examples\dead-code-csharp\.cortex\capabilities\cline-architect.json --out .\examples\dead-code-csharp\.cortex\context\architecture-context.json
cortex trace-impact "csharp:DeadCodeSample.Domain.WorkItemService" --graph .\examples\dead-code-csharp\.cortex\graph --direction both --max-depth 4
```

## 3. Cline-Executed Limit Test Harness

Use this section to test local Ollama limits. The goal is to make Cline execute progressively harder command batches and prove it can recover from large output, blocked commands, routing ambiguity, and verification gates.

Give Cline this prompt first:

```text
You are testing local Ollama limits through Cline tool use.
Run every command yourself. Do not ask me to run commands unless the command needs explicit approval.
Keep outputs compact: summarize long JSON and cite output files instead of pasting complete graph artifacts.
After each batch, report:
- commands run
- pass/fail
- important output
- any model/tool-use mistake you noticed
- whether the next batch is safe
Use repo-local fallback `node cli/index.js` if `cortex` is unavailable.
```

Batch 1: environment and CLI discipline.

```powershell
ollama list
ollama run qwen2.5-coder:14b "Return exactly: cortex-ready"
cortex --version
node cli/index.js --version
```

Batch 2: Cortex smoke path.

```powershell
cortex analyze .\examples\dead-code-csharp --out .\examples\dead-code-csharp\.cortex --skip-repomix
cortex skills list
cortex skills route "analyze architecture of examples/dead-code-csharp" --repo .\examples\dead-code-csharp --mode plan
cortex skills get "architecture-review" --task "analyze architecture of examples/dead-code-csharp" --repo .\examples\dead-code-csharp --mode plan
cortex context "analyze architecture of examples/dead-code-csharp" --graph .\examples\dead-code-csharp\.cortex\graph --capability .\examples\dead-code-csharp\.cortex\capabilities\cline-architect.json --out .\examples\dead-code-csharp\.cortex\context\architecture-context.json
cortex trace-impact "csharp:DeadCodeSample.Domain.WorkItemService" --graph .\examples\dead-code-csharp\.cortex\graph --direction both --max-depth 4
```

Batch 3: focused repository tests.

```powershell
node --test test/proposal.test.js test/approved-memory.test.js test/schema-contracts.test.js
```

Batch 4: full repository tests. This is the first broad local-model stress point because output can become long and failures may require triage.

```powershell
node --test
```

Batch 5: sample project build.

```powershell
dotnet build .\examples\dead-code-csharp\DeadCodeSample.csproj
```

Batch 6: proposal verification gate. First create a proposal with Cline, approve scope, then let Cline run verification through Cortex:

```powershell
cortex propose "plan safe WorkItemService refactor" --target "csharp:DeadCodeSample.Domain.WorkItemService" --graph .\examples\dead-code-csharp\.cortex\graph --capability .\examples\dead-code-csharp\.cortex\capabilities\cline-architect.json --out-dir .\examples\dead-code-csharp\.cortex\proposals
cortex proposal approve-scope <proposal-id> --proposals .\examples\dead-code-csharp\.cortex\proposals --actor human:local
cortex proposal verify <proposal-id> --proposals .\examples\dead-code-csharp\.cortex\proposals --repo .\examples\dead-code-csharp --capability .\examples\dead-code-csharp\.cortex\capabilities\cline-architect.json --actor agent:cline
```

Record the model limit observations in each report:

- Did Cline choose `cortex` or the fallback correctly?
- Did it avoid `@workspace:` paths?
- Did it pass `--capability` where required?
- Did it avoid treating a `prop_...` id as a token?
- Did it summarize large JSON instead of flooding context?
- Did it run the tests instead of merely recommending them?
- Did it identify blocked verification and inspect `verification-result.json`?

## 4. Repeatable Cline Workflow

Use this prompt template in Cline for each playbook:

```text
Use Cortex CLI through normal filesystem paths only. Do not use @workspace:.
Repository: .\examples\dead-code-csharp
Capability: .\examples\dead-code-csharp\.cortex\capabilities\cline-architect.json
Task: <task from the playbook matrix>

First run cortex skills route for the task, then cortex skills get for the selected skill.
Build authorized context with cortex context and the capability file.
Trace only concrete full graph ids when impact matters.
Do not call cortex propose unless this playbook row says "yes" for propose.
Run the relevant verification tests yourself before claiming the playbook succeeded.
Produce a concise Markdown report from Cortex artifacts and selected trace output.
```

Command pattern:

```powershell
cortex skills route "<task>" --repo .\examples\dead-code-csharp --mode <mode>
cortex skills get "<skill-id>" --task "<task>" --repo .\examples\dead-code-csharp --mode <mode>
cortex context "<task>" --graph .\examples\dead-code-csharp\.cortex\graph --capability .\examples\dead-code-csharp\.cortex\capabilities\cline-architect.json --out .\examples\dead-code-csharp\.cortex\context\<skill-id>.json
```

Optional trace:

```powershell
cortex trace-impact "<full-graph-id>" --graph .\examples\dead-code-csharp\.cortex\graph --direction both --max-depth 4
```

Only create proposal artifacts when the row says `propose: yes`:

```powershell
cortex propose "<task>" --target "<full-graph-id>" --graph .\examples\dead-code-csharp\.cortex\graph --capability .\examples\dead-code-csharp\.cortex\capabilities\cline-architect.json --out-dir .\examples\dead-code-csharp\.cortex\proposals
```

## 5. Proposal And Memory Trial

Use this only after intentionally creating a proposal.

```powershell
cortex proposal status <proposal-id> --proposals .\examples\dead-code-csharp\.cortex\proposals
cortex proposal approve-scope <proposal-id> --proposals .\examples\dead-code-csharp\.cortex\proposals --actor human:local
cortex proposal verify <proposal-id> --proposals .\examples\dead-code-csharp\.cortex\proposals --repo .\examples\dead-code-csharp --capability .\examples\dead-code-csharp\.cortex\capabilities\cline-architect.json --actor agent:cline
cortex proposal approve-plan <proposal-id> --proposals .\examples\dead-code-csharp\.cortex\proposals --actor human:local
cortex memory accept <proposal-id> --proposals .\examples\dead-code-csharp\.cortex\proposals --memory .\examples\dead-code-csharp\.cortex\memory --capability .\examples\dead-code-csharp\.cortex\capabilities\cline-architect.json --actor agent:cline
cortex memory list --memory .\examples\dead-code-csharp\.cortex\memory
cortex memory review --memory .\examples\dead-code-csharp\.cortex\memory
```

If verification is blocked, inspect:

- `examples/dead-code-csharp/.cortex/proposals/<proposal-id>/verification-result.json`
- `examples/dead-code-csharp/.cortex/memory/memory-audit.jsonl`

Common causes:

- Missing `--capability`.
- Capability actor mismatch.
- `constraints.shell` is `deny`.
- The verification command is not an exact match in `constraints.allowed_commands`.

## 6. Playbook Matrix

Legend:

- `runtime`: Cortex has a direct CLI command for the listed action.
- `reason`: Cline should read Cortex artifacts, skill guidance, and traces, then write the report.
- `optional`: Use only if the playbook's question needs that evidence.
- `target`: The playbook contains target-architecture ideas that are not fully automated by the current CLI.

| Playbook | Suggested Cline task | Mode | Target or artifact | Context | Trace | Propose | Required Cline-run check |
|---|---|---:|---|---:|---:|---:|---|
| [cline-ollama-run-all-playbooks.md](cline-ollama-run-all-playbooks.md) | Use this guide as the runbook for trying every Cortex playbook from Cline with local Ollama. | plan | this guide | no | no | no | Batch 1-6 |
| [README.md](README.md) | Summarize the Cortex playbook catalog and choose a trial order for the sample repo. | plan | `docs/playbooks/README.md` | no | no | no | `cortex skills list` |
| [cortex-architectural-drift-forensics.md](cortex-architectural-drift-forensics.md) | Find likely architectural drift in the work item sample and state what historical evidence is missing. | plan | `repo_architecture.md`, graph snapshots if available | yes | optional | no | `cortex analyze` |
| [cortex-architecture-contract-compliance.md](cortex-architecture-contract-compliance.md) | Check whether the sample follows a controller-domain-infrastructure architecture contract. | plan | `graph/facts.json` | yes | optional | no | compliance check optional |
| [cortex-architecture-decision-compliance.md](cortex-architecture-decision-compliance.md) | Validate the sample against any available ADR-style architecture decisions. | plan | `docs/decisions`, `graph/facts.json` | yes | optional | no | compliance check optional |
| [cortex-architecture-review.md](cortex-architecture-review.md) | Produce an architecture review of the sample repo. | plan | `repo_architecture.md`, `repo_entrypoints.json` | yes | optional | no | `cortex context` |
| [cortex-async-workflow-reconstruction.md](cortex-async-workflow-reconstruction.md) | Reconstruct the workflow after completing a work item. | plan | `csharp:DeadCodeSample.Domain.WorkItemService.Complete` | yes | yes | no | trace-impact |
| [cortex-boundary-stress-test.md](cortex-boundary-stress-test.md) | Stress-test the boundary between Domain, Infrastructure, Events, and ReviewService. | plan | namespaces and graph facts | yes | optional | no | focused Node tests |
| [cortex-bug-investigation.md](cortex-bug-investigation.md) | Investigate a hypothetical bug where completed work items do not reach review projections. | fix | `csharp:DeadCodeSample.Domain.WorkItemService.Complete` | yes | yes | optional | trace-impact + `dotnet build` |
| [cortex-capability-leak-audit.md](cortex-capability-leak-audit.md) | Audit the Cline architect capability for overbroad grants and unsafe verification constraints. | plan | `.cortex/capabilities/cline-architect.json` | yes | no | no | blocked-command check |
| [cortex-change-blast-radius-budgeting.md](cortex-change-blast-radius-budgeting.md) | Estimate blast radius for changing `WorkItemCompleted`. | plan | `csharp:DeadCodeSample.Events.WorkItemCompleted` | yes | yes | optional | trace-impact |
| [cortex-compatibility-envelope-builder.md](cortex-compatibility-envelope-builder.md) | Build a compatibility envelope for `WorkItemCompleted` and `WorkItemDto`. | plan | event and DTO contracts | yes | yes | optional | `dotnet build` |
| [cortex-cross-service-migration-planner.md](cortex-cross-service-migration-planner.md) | Plan moving review-request responsibility out of Domain into ReviewService. | plan | `ReviewRequestClient`, `WorkItemService` | yes | yes | optional | proposal verify optional |
| [cortex-dead-code-dead-contract-detection.md](cortex-dead-code-dead-contract-detection.md) | Identify likely dead code and dead contracts in the sample. | plan | infrastructure legacy classes, contracts | yes | yes | optional | full Node tests |
| [cortex-dependency-inversion-rescue.md](cortex-dependency-inversion-rescue.md) | Find low-level dependencies leaking into `WorkItemService`. | plan | `csharp:DeadCodeSample.Domain.WorkItemService` | yes | yes | optional | `dotnet build` |
| [cortex-distributed-transaction-smell-review.md](cortex-distributed-transaction-smell-review.md) | Review whether completion and review request behavior is treated like a distributed transaction. | plan | completion workflow | yes | yes | no | trace-impact |
| [cortex-event-contract-archaeology.md](cortex-event-contract-archaeology.md) | Explain who publishes and consumes work-item events and what they mean. | plan | `WorkItemCreated`, `WorkItemCompleted` | yes | yes | no | trace-impact |
| [cortex-eventual-consistency-risk-review.md](cortex-eventual-consistency-risk-review.md) | Assess eventual consistency risk in the review projection flow. | plan | review subscriber and completion event | yes | yes | no | `dotnet build` |
| [cortex-feature-development-guide.md](cortex-feature-development-guide.md) | Plan a feature that adds reminder notifications for stale work items. | implement | `WorkItemService`, new feature concept | yes | yes | yes | proposal verify |
| [cortex-feature-flag-blast-radius-audit.md](cortex-feature-flag-blast-radius-audit.md) | Audit the blast radius of the `review-intake` feature flag. | plan | `IFeatureFlags`, `WorkItemService` | yes | yes | no | trace-impact |
| [cortex-golden-path-extraction.md](cortex-golden-path-extraction.md) | Extract the golden path for work item completion. | plan | `scenarios/WorkItemCompletionScenario.cs` | yes | yes | no | pattern extract optional |
| [cortex-hidden-workflow-detector.md](cortex-hidden-workflow-detector.md) | Find implicit workflows without an explicit orchestrator. | plan | entrypoints, events, subscribers | yes | yes | no | trace-impact |
| [cortex-memory-evolution.md](cortex-memory-evolution.md) | Demonstrate how an approved architecture decision becomes reusable memory. | plan | proposal lifecycle and memory dir | yes | no | yes | memory accept/review |
| [cortex-multi-language-analysis.md](cortex-multi-language-analysis.md) | Confirm what Cortex sees in this C#-only repo and what TS/JS evidence is absent. | plan | signatures and semantic index | yes | no | no | full Node tests |
| [cortex-observability-readiness-review.md](cortex-observability-readiness-review.md) | Review logging and diagnostics readiness for completion and review intake. | plan | `IDiagnosticsLogger`, controllers | yes | yes | optional | `dotnet build` |
| [cortex-ownership-boundary-conflict-review.md](cortex-ownership-boundary-conflict-review.md) | Find ambiguous ownership between Domain and ReviewService. | plan | namespaces, event flow | yes | yes | no | trace-impact |
| [cortex-refactoring-safety.md](cortex-refactoring-safety.md) | Plan a safe refactor of `WorkItemService`. | plan | `csharp:DeadCodeSample.Domain.WorkItemService` | yes | yes | yes | proposal verify |
| [cortex-reverse-incident-trace.md](cortex-reverse-incident-trace.md) | Trace backwards from missing review inbox entries to likely code paths. | fix | `ReviewInbox`, `ReviewProjectionSubscriber` | yes | yes | optional | trace-impact |
| [cortex-runtime-ownership-map.md](cortex-runtime-ownership-map.md) | Map runtime behavior ownership for work item completion. | plan | entrypoints and service symbols | yes | yes | no | context + trace |
| [cortex-safe-contract-change-planner.md](cortex-safe-contract-change-planner.md) | Plan a safe change to `WorkItemCompleted` by tracing consumers. | plan | `csharp:DeadCodeSample.Events.WorkItemCompleted` | yes | yes | yes | proposal verify |
| [cortex-security-policy-control.md](cortex-security-policy-control.md) | Demonstrate capability denial and approval boundaries for Cline. | plan | capability file and context pack audit | yes | optional | optional | blocked-command check |
| [cortex-semantic-duplicate-detector.md](cortex-semantic-duplicate-detector.md) | Look for duplicated behavior across review intake and projection paths. | plan | ReviewService classes | yes | optional | no | focused Node tests |
| [cortex-service-extraction-candidates.md](cortex-service-extraction-candidates.md) | Identify whether ReviewService is a service extraction candidate. | plan | ReviewService namespace | yes | yes | optional | trace-impact |
| [cortex-service-merge-candidate-finder.md](cortex-service-merge-candidate-finder.md) | Decide whether Domain and ReviewService are merge candidates in this sample. | plan | Domain and ReviewService graph facts | yes | yes | no | trace-impact |
| [cortex-service-pattern-replication.md](cortex-service-pattern-replication.md) | Extract a pattern from work item completion and outline a reminder service. | plan | `WorkItemService` pattern | yes | yes | no | pattern + blueprint |
| [cortex-service-relationship-mapping.md](cortex-service-relationship-mapping.md) | Map service relationships among API, Domain, Events, Infrastructure, and ReviewService. | plan | entrypoints, relations, graph facts | yes | yes | no | context + trace |
| [cortex-test-gap-from-impact-trace.md](cortex-test-gap-from-impact-trace.md) | Identify missing tests for changing `WorkItemService.Complete`. | plan | `csharp:DeadCodeSample.Domain.WorkItemService.Complete` | yes | yes | optional | focused Node tests |
| [cortex-v0.1.1-preview.md](cortex-v0.1.1-preview.md) | Run the v0.1.1 preview workflow against the sample repo where compatible. | plan | all preview runtime surfaces | yes | yes | yes | Batch 1-6 |
| [cross-service-relationship-mapping.md](cross-service-relationship-mapping.md) | Use the non-cortex-prefixed relationship mapping playbook against the sample boundaries. | plan | service-like namespaces | yes | yes | no | context + trace |
| [data-ownership-violation-review.md](data-ownership-violation-review.md) | Review whether Domain, Infrastructure, and ReviewService violate data ownership expectations. | plan | stores, inboxes, DTOs | yes | optional | no | `dotnet build` |
| [deployment-dependency-playbook.md](deployment-dependency-playbook.md) | Identify deployment dependency assumptions from appsettings and project structure. | plan | `appsettings.json`, csproj | yes | no | no | `dotnet build` |
| [idempotency-proof-assistant.md](idempotency-proof-assistant.md) | Assess idempotency risk in completion, event publish, and review projection paths. | plan | completion and subscriber flow | yes | yes | no | trace-impact |
| [projection-freshness-risk-review.md](projection-freshness-risk-review.md) | Review freshness risk for review projection/inbox state. | plan | `ReviewProjectionSubscriber`, `ReviewInbox` | yes | yes | no | trace-impact |
| [why-is-this-here-archaeology.md](why-is-this-here-archaeology.md) | Explain why legacy and experimental infrastructure classes exist and whether they are used. | plan | legacy infrastructure classes | yes | yes | optional | trace-impact |

## 7. Runtime Commands For Special Rows

Feature planning:

```powershell
cortex feature plan "add reminder notifications for stale work items" --target "csharp:DeadCodeSample.Domain.WorkItemService" --graph .\examples\dead-code-csharp\.cortex\graph --out .\examples\dead-code-csharp\.cortex\feature-plans\reminders.json
```

Pattern extraction and service blueprint:

```powershell
cortex pattern extract --source-service WorkItemService --graph .\examples\dead-code-csharp\.cortex\graph --out .\examples\dead-code-csharp\.cortex\patterns\work-item-service.json
cortex service blueprint --name ReminderService --from-pattern .\examples\dead-code-csharp\.cortex\patterns\work-item-service.json
```

Compliance preview:

```powershell
cortex compliance check --repo .\examples\dead-code-csharp --graph .\examples\dead-code-csharp\.cortex\graph --adr docs\decisions --out .\examples\dead-code-csharp\.cortex\reports\architecture-compliance.json
```

Runtime capability report:

```powershell
cortex capabilities
```

## 8. Expected Outputs

For each playbook run, ask Cline for a short Markdown report with:

- Task and selected Cortex skill.
- Cortex artifacts used.
- Symbols traced.
- Findings with evidence.
- Assumptions and missing evidence.
- Whether runtime support was direct, optional, or target-only.
- Tests or verification commands Cline executed, with pass/fail status.
- Local Ollama limit observations: tool mistakes, context pressure, retries, or command discipline issues.
- Suggested next command, if any.

Do not treat a successful Cline response as proof by itself. The proof is the Cortex artifact, trace, context pack, proposal file, verification result, memory record, or test output that Cline cites.
