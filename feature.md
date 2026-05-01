## Updated verdict after this new round

This version is **clearly stronger** than the previous one.

The biggest upgrade is that Cortex now has moved from:

> “graph + trace impact + preview proposal system”

to:

> **“graph + architecture facts v2 + detector-backed compliance preview + feature planning preview + service blueprint preview.”**

That is exactly the direction I criticized as missing in earlier rounds.

My updated readiness score:

| Capability                                    | Previous round | This round |
| --------------------------------------------- | -------------: | ---------: |
| Repository understanding                      |            80% |    **82%** |
| Feature-development planning                  |            65% |    **72%** |
| Troubleshooting / static impact tracing       |            65% |    **67%** |
| Architecture extraction                       |            60% |    **68%** |
| Create new service from existing architecture |            50% |    **58%** |
| ADR/NFR compliance checking                   |            45% |    **58%** |
| Extract reusable reference patterns           |            55% |    **63%** |
| Production dev-team automation platform       |         45–50% | **52–58%** |

This is no longer just “better context for agents.” It is becoming a **repo-native architecture intelligence layer**.

But it is still not yet a full autonomous engineering platform. The current runtime itself says that full tool invocation enforcement, patch mutation enforcement, generated tool activation, and production MCP integration remain target architecture. That matters, because older docs still describe MCP/session workflows as if already complete: MCP tools, `create_session`, `advance_session`, `submit_node_result`, verification, approval, and session memory are documented as an end-to-end flow. 

---

# What changed meaningfully

## 1. Architecture facts v2 is the right abstraction

This is the most important improvement.

You now have `src/core/architecture-facts.js`, which normalizes legacy facts into a stronger fact model:

```json
{
  "id": "fact:event.publish:...",
  "type": "event.publish",
  "subject": "file:...",
  "object": "WorkItemCompleted",
  "file": "...",
  "line": 10,
  "extractor": "ts-event-publish-call",
  "confidence": 0.9,
  "evidenceText": "...",
  "reason": "..."
}
```

That is exactly the missing layer I asked for previously.

This matters because architecture intelligence needs **claims with evidence**, not just graph nodes. The graph tells you relationships. The fact model tells you why Cortex believes those relationships exist.

That unlocks:

* compliance checks
* feature planning
* pattern extraction
* service blueprints
* impact trace explanations
* confidence-based review

This is a major product upgrade.

## 2. Compliance is no longer only Markdown parsing

Previous round: compliance was mostly “parse ADR/NFR markdown and mark unknown.”

This round: `src/core/compliance.js` now includes a detector registry.

I saw detectors such as:

* `event-publisher-requires-outbox`
* `public-api-requires-auth`
* `feature-flag-requires-expiry`

That is the correct move.

This changes my verdict from:

> “ADR/NFR compliance is mostly missing”

to:

> **“ADR/NFR compliance has a real preview foundation.”**

However, it is still only a foundation. The detectors are still broad and heuristic. For example, `event-publisher-requires-outbox` looks for event-publisher facts and then searches for `outbox` evidence in architecture facts. That can catch obvious issues, but it does not yet prove transactional outbox correctness.

So the claim should be:

> Cortex can run detector-backed architecture compliance previews.

Not:

> Cortex proves ADR/NFR compliance.

That distinction is important.

## 3. Feature planning is now a real CLI concept

You now have:

```bash
cortex feature plan "add reminder notifications" --target <graph-symbol-id>
```

And `src/core/feature-plan.js` creates an artefact using:

* trace impact
* graph nodes
* architecture facts
* compliance report
* pattern packages
* affected files
* events involved
* verification plan
* open questions

This is a strong step toward your target: **feature development for dev teams**.

The current output is still more of a **planning brief** than a full implementation design, but it is now something a team could actually use before asking Copilot/Codex/Claude to implement.

The product is becoming:

```text
Analyze repo
→ build graph/facts
→ trace impact
→ check contracts
→ extract patterns
→ produce feature plan
→ agent implements with bounded context
```

That is a good architecture.

## 4. Pattern extraction and service blueprint are now more useful

`src/core/patterns.js` now extracts:

* participants
* roles
* related files
* facts by layer
* API facts
* messaging facts
* persistence facts
* configuration facts
* confidence per layer
* forbidden shortcuts
* verification plan

Then `createServiceBlueprint` emits:

* scaffold plan
* events to publish
* events to subscribe
* data entities
* configuration keys
* feature flags
* ADR/NFR checks
* manual review items
* section confidence
* required tests
* guardrails

That is much closer to your goal:

> “extract reference patterns to be used in other development.”

Still not enough to generate production code, but the artefact is starting to become useful.

I would now describe this as:

> **plan-level service replication**, not scaffolding.

---

# The biggest improvement: your product loop is emerging

Earlier, Cortex felt like a collection of pieces.

Now the loop is visible:

```text
repo source
  ↓
analysis artefacts
  ↓
architecture facts v2
  ↓
resource graph
  ↓
trace impact
  ↓
context pack
  ↓
proposal / feature plan
  ↓
compliance check
  ↓
pattern extraction
  ↓
service blueprint
```

That is a coherent product.

The old Cortex docs describe context tiers as the mechanism that prevents structural context overload by selecting minimum viable artefacts per task.  This new implementation makes that idea more useful because the selected context can now include graph/facts/compliance/pattern artefacts, not just repomix/signatures/index files.

---

# Remaining implementation weaknesses

## 1. Compliance detectors are still too shallow

Detector-backed compliance is the right design, but the first detectors are still too generic.

Example: `event-publisher-requires-outbox` currently seems to treat any architecture fact mentioning `outbox` as enough to pass. But a real outbox rule needs to know:

* Is the event published after a durable state change?
* Is the outbox write in the same transaction as the aggregate/data mutation?
* Is there a dispatcher?
* Is the dispatcher idempotent?
* Is the event marked as sent only after successful publish?
* Is failure retried?
* Are duplicate publishes handled?

The current detector can catch:

> “There are event publishers but no visible outbox evidence.”

It cannot yet prove:

> “This publisher correctly implements the transactional outbox pattern.”

So the next level is **detector-specific evidence requirements**.

Example:

```json
{
  "detector": "event-publisher-requires-transactional-outbox",
  "requiredEvidence": [
    "event.publish",
    "data.write",
    "outbox.write",
    "transaction.boundary",
    "outbox.dispatcher",
    "idempotency.key"
  ]
}
```

## 2. Feature planning is still not implementation-ready

`createFeaturePlan` currently finds affected files through trace impact, references existing pattern IDs, pulls contracts touched, detects existing event facts, and creates a generic verification plan.

That is useful, but the next step is to output implementation-ready sections:

```json
{
  "implementationSlices": [
    {
      "slice": "API boundary",
      "files": [],
      "changes": [],
      "risks": [],
      "tests": []
    },
    {
      "slice": "domain behavior",
      "files": [],
      "changes": [],
      "risks": [],
      "tests": []
    },
    {
      "slice": "messaging",
      "files": [],
      "events": [],
      "idempotency": [],
      "tests": []
    }
  ]
}
```

Right now, it tells the agent **where to look**. It does not yet tell the agent **how to implement safely enough**.

## 3. Service blueprint is still plan-only

This is honest in the code: blueprint status is `plan_only`.

That is good.

But for your goal — “create a new service based on this architecture” — the blueprint needs more concrete generation targets:

* file tree
* project/module references
* class/interface names
* endpoint templates
* event contract templates
* repository/data-access templates
* test templates
* observability templates
* config templates
* Docker/Kubernetes/deployment files if relevant

Current service blueprint is probably good enough for:

> “Tell Copilot how to create a similar service.”

Not yet good enough for:

> “Scaffold the service.”

## 4. The graph/fact extractors are still heuristic-heavy

Architecture facts v2 is a major improvement, but the quality still depends on the upstream extractors.

Current extraction appears strongest for:

* TS/JS route-ish patterns
* event publish/subscribe naming
* config keys
* feature flag-like calls
* C# class/type signatures
* C# `DbSet<T>` and route attributes

Still likely weak for:

* indirect HTTP calls through typed clients
* Refit/gRPC/generated clients
* NATS/Kafka/RabbitMQ wrappers
* MediatR-style command/event dispatch
* EF queries not visible as `DbSet`
* SQL stored procedures
* event topic names built through constants/config
* DI container registration meaning
* deployment/runtime topology
* ownership/team boundaries
* auth policies and authorization handlers

That means Cortex can produce useful hypotheses, but dev teams will still need manual validation.

## 5. Runtime boundary is clearer, but docs are still risky

The new `README.md` is much more honest: it says MCP production runtime and full enforcement remain target architecture.

But older docs still say Cortex exposes MCP over stdio and provides 17 tools with an end-to-end recommended workflow.  The session model docs also describe persistent session DAG execution with plan, approval, implement, verification, repair, docs, and review nodes. 

If those docs ship with the package, they can mislead users.

You should split documentation into:

```text
/docs/current
/docs/preview
/docs/target-architecture
```

Because right now the project contains all three mixed together.

## 6. I could not verify the test suite

I attempted to run the CLI, but the uploaded zip does not include `node_modules`, so `node cli/index.js --help` failed because `commander` was missing.

I then attempted `npm ci --ignore-scripts --no-audit --no-fund`, but it timed out in this environment. Because of that, I did **not** execute the full test suite.

I did inspect the tests. They are meaningful and cover the new areas:

* architecture facts
* graph generation
* detector-backed compliance preview
* pattern extraction
* service blueprint
* feature plan
* capability context
* schema contracts
* intent routing

But I cannot honestly claim runtime green status.

---

# Evaluation against your exact target use cases

## 1. Feature development

**Current answer: usable for planning, not yet autonomous implementation.**

This round makes feature development much more credible. `cortex feature plan` is the missing bridge between “understand repo” and “ask agent to implement.”

What it can now do:

* identify affected files
* include trace-impact summary
* connect affected files to architecture facts
* include contracts touched
* list events already visible in affected areas
* list reference pattern IDs
* propose verification steps
* surface open questions

What is still missing:

* implementation slices
* generated patch plan
* test selection by affected behavior
* risk budget
* acceptance criteria
* docs update diff
* ADR/NFR update proposals
* feature flag strategy
* rollback plan

Readiness: **72% for planning, 45% for implementation automation.**

## 2. Troubleshooting

**Current answer: useful for static investigation, still weak for runtime troubleshooting.**

Trace-impact remains the best troubleshooting primitive. Architecture facts improve it because now impact paths can be explained with fact evidence.

Good for:

* “What can this symbol/file affect?”
* “What upstream/downstream code is related?”
* “What event/API/config/data facts are near this?”
* “What tests or files should I inspect?”

Still weak for:

* production incident timelines
* log correlation
* distributed traces
* queue lag/DLQ analysis
* payload-specific failures
* tenant-specific data issues
* deployment drift

Readiness: **67% static, 35–40% runtime.**

## 3. Understanding

**Current answer: yes, this is now strong.**

For repository understanding, this is already useful. The system can generate layered artefacts, architecture facts, graph nodes/edges, impact traces, semantic indexes, signatures, and summaries.

This remains the safest and strongest demo use case.

Readiness: **82%.**

## 4. Extract architecture and create a new service from it

**Current answer: much closer, but still blueprint-only.**

The new pattern and service blueprint flow is the correct product path.

It can now support:

```text
“Use WorkItemService as a reference and produce a plan for ReminderService.”
```

It cannot yet safely support:

```text
“Generate ReminderService fully, with correct code, tests, deployment config, and contract compliance.”
```

To get there, the blueprint must become template-backed and convention-aware.

Readiness: **58%.**

## 5. Check known ADRs and NFRs against the repository and update accordingly

**Current answer: preview yes, real governance no.**

The compliance command is now worthwhile. It parses ADR/NFR markdown, supports detector metadata, runs detector results, writes reports, and separates pass/fail/unknown.

This is a real step forward.

But to “update accordingly,” Cortex needs:

* rule-specific remediation proposals
* affected file suggestions
* ADR/NFR change proposal output
* exception workflow
* rule severity model
* compliance history
* CI gate mode
* false-positive suppression

The older policy docs also claim high-risk sessions cannot reach implementation without explicit human approval, while command categories are still described as guidance the agent should respect rather than hard enforcement.  That distinction still matters for governance.

Readiness: **58% for compliance preview, 30–35% for actual governance enforcement.**

## 6. Extract reference patterns for other development

**Current answer: yes, as reusable planning artefacts.**

This is one of the strongest improvements.

The pattern package plus service blueprint gives you a reusable architectural reference loop.

Still missing for mature pattern reuse:

* pattern variants
* “mandatory vs optional” role classification
* counterexamples
* known exceptions
* source-to-target mapping
* generated file plan
* explicit replacement variables
* test template mapping
* confidence thresholds
* review checklist

Readiness: **63%.**

---

# The product is now at a turning point

You have enough pieces that the next step should not be “add more playbooks.”

You already have many playbooks and skills.

The next step should be to make the runtime produce **higher-grade artefacts**.

## Build next: feature-plan v2

Current feature plan:

```text
affected files
contracts touched
events introduced
verification plan
open questions
evidence
```

Feature-plan v2 should add:

```text
implementation slices
contract risks
test gaps
architecture constraints
reference pattern mappings
docs/ADR/NFR update proposals
rollback strategy
manual review gates
```

This becomes the main dev-team workflow.

## Build next: compliance detector registry v2

Add detector types:

```text
event-publisher-transactional-outbox
consumer-idempotency-required
public-api-auth-required
tenant-filter-required
cross-service-call-timeout-required
feature-flag-expiry-required
bff-no-direct-db-write
service-no-ui-dependency
repository-no-http-call
controller-no-business-logic
```

Each detector should declare:

```json
{
  "requiresFacts": [],
  "passesWhen": [],
  "failsWhen": [],
  "unknownWhen": [],
  "recommendedFix": [],
  "confidenceRules": []
}
```

## Build next: pattern package v2

Pattern package should become executable by an agent:

```json
{
  "variables": {
    "SourceService": "WorkItemService",
    "TargetService": "ReminderService"
  },
  "templateFiles": [],
  "roleMappings": [],
  "requiredInterfaces": [],
  "requiredTests": [],
  "forbiddenShortcuts": [],
  "contractChecks": []
}
```

## Build next: blueprint-to-task generation

The blueprint should produce a task list:

```json
{
  "tasks": [
    {
      "id": "create-api-endpoint",
      "files": [],
      "prompt": "...",
      "verification": []
    },
    {
      "id": "create-domain-service",
      "files": [],
      "prompt": "...",
      "verification": []
    }
  ]
}
```

Then an external agent can execute tasks one by one.

---

# My updated final assessment

This is now a **credible architecture-intelligence MVP**.

The jump from the previous version is real because you added the three missing runtime concepts:

1. **Architecture facts v2**
2. **Detector-backed compliance preview**
3. **Feature planning / pattern / service blueprint artefacts**

That directly addresses your original goals.

But the current product is still mostly:

> **planning, evidence, context selection, and review scaffolding**

not:

> **safe autonomous software delivery**

That is fine. In fact, it is probably the right order.

The next make-or-break question is:

> Can Cortex produce artefacts that are concrete enough that an AI agent can implement safely without rediscovering the architecture every time?

You are getting close, but not there yet.

My recommended positioning right now:

> **Cortex is a local repository intelligence engine that extracts architecture facts, maps impact, checks architecture contracts, and produces evidence-backed feature and service blueprints for AI-assisted development.**

Avoid claiming:

> autonomous implementation, full policy enforcement, complete MCP runtime, or proven ADR/NFR compliance.

Those are still future states.
