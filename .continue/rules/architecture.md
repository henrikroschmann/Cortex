# Architecture Rules

These rules apply to Cortex architecture, documentation, playbooks, prompts, and implementation work.

## Core doctrine

- No capability = no context.
- No context = no reasoning.
- No verification = no trust.
- No human approval = no memory.

## Runtime truth

Runtime code is the highest source of truth.

Use this priority order when sources conflict:

1. Current repository code
2. `package.json`
3. CLI command definitions
4. Package exports
5. Tests
6. Runtime-consumed schemas
7. Generated artifacts
8. Current-state documentation
9. Architecture documentation
10. Roadmap, research, raw sources, and historical notes

Existing documentation may be stale.

Do not claim a capability is implemented unless runtime evidence proves it.

## Capability status labels

Use explicit status labels:

- Implemented
- Partially implemented
- Planned
- Target architecture
- Historical
- Draft
- Unverified

A schema file alone does not prove runtime behavior.

A documentation claim alone does not prove runtime behavior.

A test can support runtime behavior, but if the runtime code is missing or unclear, mark the capability as **Partially implemented** or **Unverified**.

## Cortex product framing

Preferred framing:

> Cortex is a repository intelligence generator evolving into a capability-oriented control plane for human-approved AI-assisted software engineering.

Do not describe Cortex as a complete autonomous AI agent runtime unless the runtime code proves that.

Do not overstate:

- MCP runtime
- durable memory
- generated tool lifecycle
- autonomous execution
- production-grade capability enforcement
- complete proposal lifecycle
- full verification lifecycle

## Architecture model

Describe Cortex as a staged system:

```txt
repository analyzer
  -> artifact generator
  -> resource graph
  -> trace-impact
  -> capability-gated context
  -> evidence-first proposals
  -> verification
  -> human approval
  -> memory
  -> tool generation
````

For each stage, clearly state whether it is:

```txt
Implemented
Partially implemented
Planned
Target architecture
Unverified
```

## Evidence-first behavior

Every architectural claim should be backed by evidence where possible.

Valid evidence includes:

* source file
* CLI command
* package export
* runtime-consumed schema
* generated artifact
* test file
* graph output
* trace-impact output

Use these labels when reasoning:

* Fact
* Inference
* Assumption
* Unverified

Do not invent service relationships, runtime behavior, policies, or enforcement points.

If evidence is missing, say so.

## Capability and context rules

Capability checks must gate context access.

Do not assume access to denied context.

Do not bypass capability checks.

Do not recommend loading all repository context by default.

Do not treat context as safe merely because it is available.

If a capability is missing, the correct behavior is to deny, reduce, or request scoped context — not to guess.

## Proposal and verification rules

Evidence-first proposals must include:

* problem statement
* relevant evidence
* assumptions
* impacted files/components
* proposed change
* risks
* verification plan
* rollback or recovery notes where relevant

Do not recommend changes as safe unless verification evidence exists.

If verification is incomplete, say so.

## Human approval and memory rules

Durable memory requires human approval.

Do not store raw chain-of-thought as memory.

Do not mark memory as implemented unless runtime proves:

* memory write
* memory read
* approval gate
* invalidation or freshness handling
* scope boundaries

Memory entries should be based on durable facts, decisions, patterns, or approved lessons — not transient reasoning.

## Tool-generation rules

Spec-first tool generation is target architecture unless runtime proves otherwise.

Do not mark tool generation as implemented unless runtime proves:

* tool specification
* validation
* generation
* registration
* invocation
* lifecycle management
* safety boundaries

Generated tools must not bypass capability, policy, verification, or approval boundaries.

## Async and service architecture rules

Prefer explicit ownership and clear boundaries.

Be skeptical of orchestration hidden in:

* BFFs
* controllers
* event handlers
* jobs
* scripts
* database procedures
* migrations
* configuration

For multi-entity workflows, prefer explicit async orchestration or a workflow coordinator over hidden BFF orchestration.

Use `202 Accepted` only when work continues asynchronously after the request has been accepted.

Do not delay acknowledgement until substantial processing has already happened while still calling it async.

For event-driven workflows, always consider:

* producer
* consumer
* contract shape
* idempotency
* retries
* dead-letter behavior
* ordering
* duplicate delivery
* projection freshness
* observability
* rollback or reconciliation

Do not assume exactly-once delivery.

Do not assume eventual consistency is safe without identifying stale-read impact.

## Documentation rules

Documentation must distinguish:

* Current runtime
* Partially implemented behavior
* Target architecture
* Historical notes
* Draft ideas
* Unverified claims

Do not rewrite current-state docs based only on old architecture docs.

Do not let roadmap language leak into current implementation claims.

Historical changelog entries may keep old version numbers, but current docs must align with `package.json`.

Do not link to files that do not exist.

Do not rename files unless explicitly requested.

If a rename would improve clarity, propose it as a follow-up issue.

## Playbook rules

Playbooks must be:

* evidence-first
* capability-aware
* explicit about inputs
* explicit about missing context
* explicit about assumptions
* safe under denied context
* honest about current implementation status

A playbook may describe target behavior, but it must not imply that all required runtime capabilities exist today.

Every playbook should include:

* Purpose
* When to use
* Required Cortex capabilities
* Inputs
* Workflow
* Evidence produced
* Output
* Guardrails
* Current implementation status
* Unresolved uncertainties

## Agent safety rules

Work in small batches.

Prefer one file at a time.

Do not retry failed tool calls indefinitely.

If a tool call fails:

1. Identify the exact failure.
2. Correct the call once.
3. If the corrected call fails, stop retrying that action.
4. Record the failed action.
5. Continue with a different safe task or return a summary.

Hard limits:

* Maximum 2 attempts per file edit.
* Maximum 2 attempts per file read.
* Maximum 1 retry for terminal commands.
* Never repeat the same failed tool call with the same arguments.
* Never loop on `read_file`, `edit_file`, `ls`, `grep`, `find`, `rg`, or terminal commands.
* If editing fails, provide the intended patch under **Manual patch required**.

Do not repeatedly narrate intended tool use.

Avoid repeated phrases such as:

```txt
Wait, I will use read_file...
Actually, I will use read_file...
Let me just use read_file...
```

If tool behavior is uncertain, switch to reporting mode instead of editing mode.

## Output discipline

When summarizing work, include:

* files changed
* files added
* files skipped
* failed edits
* runtime evidence used
* unresolved uncertainties
* recommended follow-up issues

Never claim a file was changed unless the tool confirms it.
