I analysed the latest uploaded archive: **`Cortex (3).zip`**.

This version is better again, especially around **human-in-the-loop**, but it also makes the remaining gap to the “full solution” clearer.

## Updated verdict

This version is now best described as:

> **A local repository intelligence engine with graph/fact extraction, impact tracing, capability-gated context packs, evidence-first proposal artefacts, human-approved memory preview, detector-backed compliance preview, feature planning v2, pattern extraction v2, and service blueprint task planning.**

That is a serious MVP direction.

But it is still not yet:

> **A full human-governed AI development runtime that safely executes changes, enforces architecture, verifies outputs, updates memory, and integrates into team review systems.**

My updated readiness estimate:

| Capability                                   | Previous |     Latest |
| -------------------------------------------- | -------: | ---------: |
| Repository understanding                     |      82% |    **84%** |
| Feature-development planning                 |      72% |    **76%** |
| Troubleshooting / static impact              |      67% |    **68%** |
| Architecture extraction                      |      68% |    **70%** |
| Service creation from reference architecture |      58% |    **63%** |
| ADR/NFR compliance checking                  |      58% |    **60%** |
| Reference pattern extraction                 |      63% |    **67%** |
| Human-in-the-loop workflow                   |      45% |    **58%** |
| Full production dev-team platform            |   52–58% | **55–60%** |

The jump is real, but most of the new strength is still in **planning and review artefacts**, not enforced execution.

---

# What improved in this version

## 1. Human-in-the-loop is now a visible product concept

The strongest improvement is that Cortex now has a clearer human-review loop:

```text
analyze repo
→ build graph/facts
→ create proposal
→ write evidence bundle
→ write approval.json
→ human approves/rejects
→ memory accept/reject command
→ approved memory can be included in future context packs
```

The implementation now has:

```bash
cortex propose ...
cortex memory accept <proposal-id>
cortex memory reject <proposal-id>
cortex memory list
```

And proposal directories contain:

```text
request.json
context-pack.json
evidence.json
verification.json
approval.json
memory-update.proposed.json
```

This is very good directionally.

The important product principle is now explicit:

> **No human approval means no durable memory.**

That is exactly right. You do not want agents writing long-term memory from their own unreviewed claims.

## 2. Memory is scoped and capability-gated

The approved memory implementation is no longer just “append notes somewhere.”

Accepted memory entries have:

* `scope`
* `claim`
* `source_proposal`
* `human_decision`
* `verification`
* `confidence`
* `review_after`
* `invalidates_when`

And context packs include memory only when:

1. the memory scope matches the current files/symbols, and
2. the capability token authorizes reading `memory:<entry-id>`.

That is a very good foundation.

This is one of the more mature ideas in the product now.

## 3. Feature planning v2 is more team-realistic

`feature-plan.js` now generates more useful planning sections:

* implementation slices
* contract risks
* test gaps
* reference pattern mappings
* doc proposals
* rollback strategy
* manual review gates

This is a big improvement over simply listing affected files.

For human-in-the-loop work, this matters because it creates a reviewable object:

```text
What will change?
What layer is affected?
What contracts are touched?
What tests are missing?
What docs may need updating?
Who should review this?
How do we roll back?
```

That is much closer to how a real lead engineer or architect would want to review agent-assisted work.

## 4. Service blueprint can now generate task slices

The service blueprint now has `--generate-tasks`.

That produces task-style work items such as:

* create API controller
* create domain service
* create repository
* create DbContext
* implement event publishing
* implement event handling
* setup configuration
* create unit tests
* create integration tests
* document architecture

This is a strong step toward your goal:

> “Create a new service based on an existing architecture.”

It is still not true scaffolding, but it is now a useful **agent task plan generator**.

That is probably the right intermediate step before patch generation.

## 5. The docs are more honest about current vs target

The latest README explicitly says the current version includes preview runtime features, but not full tool invocation enforcement, patch mutation enforcement, generated tool activation, or production MCP integration.

That honesty is very important.

You are no longer pretending the runtime does more than it does.

---

# Human-in-the-loop critique

## What is good

The design has the right philosophy:

```text
Agent proposes.
Cortex records evidence.
Human approves.
Only approved outcomes become durable memory.
Future agents can consume approved memory under capability scope.
```

That is exactly the right shape.

For a dev-team tool, this is much safer than:

```text
Agent says something useful.
System stores it forever.
Future agents trust it.
```

The current approach avoids the worst failure mode: **self-reinforcing hallucinated memory**.

## What is still weak

### 1. Approval is just editable JSON

Today, approval is represented by manually editing:

```text
approval.json
```

That is fine for a local preview, but it is not a trustworthy team workflow.

Anyone or anything that can edit the file can approve the memory.

There is no:

* identity proof
* signature
* review UI
* approval audit authority
* branch/PR binding
* multi-approver policy
* required reviewer by risk area
* immutable approval log
* GitHub/GitLab integration
* Slack/Teams notification
* escalation
* expiry

So the current human-in-the-loop is **conceptually correct**, but **not operationally hardened**.

### 2. `human_approval_required` is mostly metadata

Capability tokens can contain `human_approval_required`, and proposals include this in policy context.

But the system does not yet enforce a full workflow like:

```text
human_approval_required=true
→ proposal may be created
→ patch cannot be generated
→ shell cannot run
→ memory cannot be written
→ PR cannot be opened
until approval is recorded
```

Right now, the strongest enforcement is around memory acceptance. That is useful, but incomplete.

### 3. Review gates are generated, not executed

Feature plans now produce manual review gates like:

* architecture review
* contract compliance review
* event contract review
* data migration review
* standard review

This is excellent as planning output.

But the gates are not active workflow states. They do not block execution. They do not route to people. They do not require approval before the next step.

So today they are:

> **review recommendations**

not:

> **runtime gates**

### 4. Memory invalidation is recorded but not alive

Memory entries can have:

```json
"review_after": "...",
"invalidates_when": [...]
```

That is the right metadata.

But there is no active invalidation engine.

Cortex does not yet automatically say:

```text
This memory entry is stale because the graph target changed.
This memory entry is due for review.
This memory entry conflicts with a newer approved decision.
This memory entry should not be included anymore.
```

The context pack can mark `review_state`, but there is no lifecycle management beyond that.

### 5. Human review is not tied to evidence quality thresholds

A strong human-in-the-loop workflow should not only ask for approval. It should say **why this needs human review**.

For example:

```text
Needs human review because:
- trace confidence < 0.7
- contract detector returned unknown
- affected files include persistence layer
- event publishing detected without outbox evidence
- service blueprint section confidence is low
```

Some of this exists in feature plans, but it is not yet unified into a consistent risk/approval model.

---

# The core missing concept: review state machine

The full solution needs a first-class review workflow.

Right now you have files:

```text
proposal created
approval pending
memory accepted/rejected
```

The full solution needs states:

```text
draft
→ evidence_ready
→ needs_human_review
→ approved_for_planning
→ approved_for_patch
→ patch_generated
→ verification_running
→ verification_failed
→ repair_requested
→ verified
→ approved_for_merge
→ merged
→ memory_proposed
→ memory_approved
→ memory_active
→ memory_stale
→ memory_retired
```

Not every workflow needs every state, but Cortex needs the concept.

Without that, the human-in-the-loop part is only a manual file protocol.

With that, Cortex becomes a governed engineering workflow system.

---

# What is still lacking from the full solution

## 1. Patch generation and mutation enforcement

This is the biggest missing piece.

Cortex can now propose, plan, trace, check, and blueprint.

But it still cannot safely say:

```text
Here is the patch.
Here is why it is allowed.
Here is the exact capability scope.
Here are the files it is allowed to mutate.
Here are the contract risks.
Here are the tests it must pass.
Here is the human approval before merge.
```

The full solution needs:

```bash
cortex patch generate --from-feature-plan .cortex/feature-plan.json
cortex patch validate --patch .cortex/patches/123.diff
cortex patch apply --patch .cortex/patches/123.diff --after-approval
```

And enforcement must include:

* only allowed files changed
* denied paths blocked
* generated files match blueprint scope
* no secret/path escape
* no unrelated edits
* no test deletion
* no silent dependency additions
* no migration without approval
* no network/shell outside capability

Today, this is still target architecture.

## 2. Verification execution

Cortex currently writes verification plans, but does not fully execute and bind results into the proposal lifecycle.

The full loop should be:

```text
proposal
→ verification plan
→ run commands
→ capture output
→ classify failure
→ link result to proposal
→ if failed, generate repair plan
→ if passed, allow review/merge
```

You already have older verification concepts and schemas, but in the current runtime this is not yet a complete enforcement workflow.

A real dev-team workflow needs:

```bash
cortex verify proposal <proposal-id>
```

Output should include:

* commands run
* stdout/stderr summaries
* exit codes
* failure classification
* changed files at time of verification
* test coverage gaps
* confidence after verification
* whether approval gate can proceed

## 3. Compliance v2 is split from compliance check

This version adds `compliance-detectors-v2.js` and CLI commands:

```bash
cortex compliance list-detectors
cortex compliance run-detector
cortex compliance run-all
```

That is good.

But the main command:

```bash
cortex compliance check
```

still uses a separate detector implementation inside `compliance.js`.

So you now have **two detector worlds**:

```text
compliance.js built-in DETECTORS
compliance-detectors-v2.js DETECTOR_REGISTRY
```

That is a design smell.

The full solution should have one detector registry and everything should flow through it:

```text
ADR/NFR markdown
→ contract parser
→ detector IDs
→ detector registry v2
→ architecture facts
→ detector results
→ compliance report
→ feature plan risks
→ review gates
```

Right now, v2 detectors are available, but not fully integrated into the main compliance workflow.

## 4. Compliance detectors are still heuristic

The v2 registry is a good step, but the detector evaluation is still mostly generic pattern matching.

Example: outbox compliance still largely means:

```text
event.publish exists
and some config/entity mentions outbox
```

That does not prove transactional outbox correctness.

A production detector should check evidence chains:

```text
domain data write
+ outbox write
+ same transaction boundary
+ async dispatcher
+ retry behavior
+ idempotency/duplicate handling
+ event marked sent after publish
```

Same issue with:

* public API auth
* tenant filtering
* cross-service timeout
* idempotency
* controller business logic
* repository HTTP call

Today they are useful **review triggers**.

They are not yet strong **compliance proofs**.

## 5. Runtime incident ingestion is missing

For troubleshooting, Cortex is still mostly static.

It can trace graph impact, but it cannot ingest:

* logs
* traces
* metrics
* DLQ messages
* failing payloads
* deployment version
* environment config
* recent production errors
* tenant-specific failures
* queue lag
* slow queries

So it can help with:

```text
What code might be involved?
What architecture path is affected?
What contracts might matter?
```

But it cannot yet answer:

```text
What actually happened in production?
Which deployment introduced it?
Which event failed?
Which tenant is affected?
Which downstream service timed out?
```

For full troubleshooting, you need runtime evidence ingestion.

## 6. Architecture extraction still needs deeper language/framework support

The graph/facts model is now good enough structurally.

The weakness is still extractor depth.

Likely weak areas:

* ASP.NET middleware/auth policy extraction
* DI registration meaning
* EF Core query semantics
* SQL/stored procedure usage
* NATS/Kafka/RabbitMQ wrappers
* MediatR/command bus dispatch
* typed HTTP clients / Refit / gRPC clients
* OpenAPI/AsyncAPI contracts
* feature flags with metadata stored outside code
* Kubernetes/deployment topology
* ownership/team metadata
* test-to-symbol mapping

The full solution needs extractors that produce more precise architecture facts.

The schema is ready for it. The extraction coverage is not yet.

## 7. Service blueprint is still not scaffolding

The latest blueprint tasks are better.

But they still generate generic tasks with placeholders like:

```text
src/{{TargetService}}/{{TargetService}}Controller.cs
```

That is useful for an agent prompt.

It is not yet a true scaffold.

The full solution needs:

* actual file templates
* source-to-target role mapping
* naming rules
* project file updates
* dependency injection registrations
* test project setup
* API/event contract generation
* config registration
* documentation skeletons
* architecture contract checks
* optional code patch generation

Today:

> “Create a reviewed implementation plan.”

Future:

> “Generate a patch series with review gates.”

## 8. Evaluation harness is still missing

The roadmap correctly says this is missing.

This is important because Cortex needs proof that it improves work.

You need golden tasks such as:

```text
Given repo X, identify event publisher Y.
Given repo X, detect missing outbox.
Given repo X, create service blueprint from service A.
Given repo X, produce feature plan for target B.
Given repo X, deny context outside capability.
Given repo X, include only approved scoped memory.
```

And score:

* precision
* recall
* false positives
* false negatives
* evidence quality
* context size reduction
* reviewer acceptance
* time-to-plan
* test pass rate after agent implementation
* number of human corrections

Without this, it will be hard to prove to dev teams that Cortex helps rather than just producing plausible JSON.

## 9. Current/preview/target docs are still inconsistent

The README says compliance, feature planning, patterns, blueprints, and memory are preview.

But `docs/current/README.md` presents things like compliance check and feature plan as current/stable production features.

That mismatch is dangerous.

You should make the docs taxonomy strict:

```text
docs/current
  only implemented and stable

docs/preview
  implemented but unstable / review required

docs/target
  future architecture only
```

Right now, the docs are improving, but still not fully disciplined.

---

# What this version is good enough for

## Good use cases today

### 1. Repo understanding

Strong.

Use Cortex to answer:

```text
What is in this repo?
What are the main files?
What symbols exist?
What architecture facts can be extracted?
What graph relationships exist?
What context tier is needed?
```

### 2. Static impact analysis

Good.

Use Cortex for:

```text
If I touch this file/symbol, what else might be affected?
Which files should I inspect?
Which graph paths matter?
Which review scope is implied?
```

### 3. Feature planning

Now genuinely useful.

Use Cortex for:

```text
Generate a feature plan for this target.
Split it by API/domain/messaging/persistence/configuration.
Show test gaps.
Show contract risks.
Show rollback strategy.
Show human review gates.
```

### 4. Architecture review preparation

Good as a first-pass assistant.

Use Cortex for:

```text
Find possible ADR/NFR issues.
List detector results.
Prepare manual review items.
Show evidence and uncertainty.
```

### 5. Reference pattern extraction

Useful but not final.

Use Cortex for:

```text
Extract a reference pattern from this service.
Generate a blueprint and task list for a new service.
Give this to an agent as implementation guidance.
```

---

# What it is not yet good enough for

## Not yet good enough for autonomous feature delivery

Because there is no patch enforcement, no verification execution loop, no PR integration, and no real approval workflow.

## Not yet good enough for authoritative ADR/NFR compliance

Because detector coverage is partial and heuristic.

## Not yet good enough for production incident troubleshooting

Because there is no runtime evidence ingestion.

## Not yet good enough for safe memory as a team system

Because approval is file-edit based and invalidation/review is not active.

## Not yet good enough for service generation

Because blueprint tasks are generic and not template-backed.

---

# The human-in-the-loop model you should aim for

I would design the full version around **four human checkpoints**.

## Gate 1: Approve evidence scope

Before implementation:

```text
Did Cortex inspect the right files, graph paths, ADRs, NFRs, and reference patterns?
```

Human decision:

```text
approved_scope
rejected_scope
needs_more_evidence
```

## Gate 2: Approve implementation plan

Before patch generation:

```text
Is the feature plan acceptable?
Are the slices correct?
Are the test gaps understood?
Are review gates assigned?
```

Human decision:

```text
approved_for_patch
needs_plan_revision
rejected
```

## Gate 3: Approve patch after verification

After code generation and tests:

```text
Did the patch stay within scope?
Did verification pass?
Did compliance regress?
Are docs/ADRs/NFRs updated?
```

Human decision:

```text
approved_for_merge
needs_repair
rejected
```

## Gate 4: Approve durable memory

After the outcome:

```text
What should Cortex remember for future sessions?
What should it not remember?
When should this memory expire or be reviewed?
```

Human decision:

```text
memory_approved
memory_rejected
memory_timeboxed
memory_exception
```

This gives you a clean loop:

```text
evidence → plan → patch → verification → review → memory
```

That is the full Cortex shape.

---

# What I would build next

## 1. Unify compliance detectors

Make `compliance check` use `compliance-detectors-v2.js`.

Remove or deprecate the old local `DETECTORS` inside `compliance.js`.

Target shape:

```text
contract parser
→ normalized contracts
→ detector registry v2
→ detector result schema
→ compliance report
```

## 2. Add proposal state machine

Add:

```bash
cortex proposal get <id>
cortex proposal approve-scope <id>
cortex proposal approve-plan <id>
cortex proposal reject <id>
cortex proposal status <id>
```

Current `approval.json` can remain as storage, but the CLI should own state transitions.

## 3. Add verification execution

Add:

```bash
cortex verify proposal <id>
```

This should run allowed commands from `verification.json`, write results, and update proposal status.

## 4. Add patch validation before patch generation

Even before generating patches, add a patch validator:

```bash
cortex patch validate --proposal <id> --diff patch.diff
```

It should check:

* touched files are in scope
* denied paths are not touched
* test deletion is flagged
* package/dependency changes are flagged
* migration/schema changes trigger approval
* ADR/NFR docs updated if needed

This gives you value before full autonomous patch generation.

## 5. Make memory invalidation active

Add:

```bash
cortex memory review
cortex memory invalidate <memory-id>
cortex memory refresh --graph .cortex/graph
```

And include stale memory warnings in context packs.

## 6. Create a real evaluation harness

Add 10–20 small fixture repos with expected graph/fact/compliance outputs.

Score Cortex on:

* graph accuracy
* detector precision
* feature plan usefulness
* blueprint correctness
* false positives
* false negatives

This is what will make the product trustworthy.

---

# Blunt final assessment

This latest version has the **right bones**.

The human-in-the-loop concept is now visible and mostly correctly designed:

* evidence-first proposal
* explicit approval file
* approved memory only
* scoped memory
* capability-gated context
* review gates in feature plans

But the human-in-the-loop implementation is still a **preview protocol**, not a real workflow system.

The full solution still lacks:

* proposal state machine
* real approval identity
* review routing
* patch generation
* patch enforcement
* verification execution
* unified compliance engine
* active memory invalidation
* runtime incident ingestion
* production MCP runtime
* evaluation harness

The product is now strong enough to demo as:

> **“Cortex prepares evidence-backed, architecture-aware plans for AI-assisted development, with human-approved memory and capability-gated context.”**

It is not yet strong enough to claim:

> **“Cortex safely runs AI development workflows end to end.”**

That is the next mountain.
