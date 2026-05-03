# Cortex v0.1.1 Preview Playbook

This playbook runs the full Cortex preview workflow against `examples/task-service`.

Run all commands from the repository root.

## 1. Analyze The Example
This turned examples/task-service into Cortex artifacts under .cortex/. It built the repo graph: files, symbols, imports, containment, relationships, manifests, and context tiers. No LLM action happens here. This step creates the map an LLM can later navigate.

```bash
node cli/index.js analyze examples/task-service \
  --out examples/task-service/.cortex \
  --no-install \
  --skip-repomix
```

Expected outputs:

```txt
examples/task-service/.cortex/manifest.json
examples/task-service/.cortex/repo_signatures_ts.json
examples/task-service/.cortex/repo_signatures_all.json
examples/task-service/.cortex/repo_facts.json
examples/task-service/.cortex/repo_entrypoints.json
examples/task-service/.cortex/repo_relations.json
examples/task-service/.cortex/repo_index.json
examples/task-service/.cortex/repo_architecture.md
examples/task-service/.cortex/graph/nodes.json
examples/task-service/.cortex/graph/edges.json
examples/task-service/.cortex/graph/indexes.json
examples/task-service/.cortex/graph/manifest.json
```

## 2. Find A Graph Symbol
This identifies the stable graph node IDs Cortex uses instead of vague file names. In your run, the important target was probably:
`typescript:src/domain/task-service.ts:completeTask`
That symbol becomes the handle for impact tracing, context selection, proposals, and memory.

Use Node to find the generated symbol for `completeTask`:

```bash
node --input-type=module -e '
import fs from "node:fs";
const nodes = JSON.parse(fs.readFileSync("examples/task-service/.cortex/graph/nodes.json", "utf8"));
console.log(nodes.filter(node => node.type === "symbol").map(node => `${node.id}  ${node.file}`).join("\n"));
'
```

The expected target is:

```txt
typescript:src/domain/task-service.ts:completeTask
```

Set it in your shell if you want shorter commands:

```bash
TARGET='typescript:src/domain/task-service.ts:completeTask'
```

## 3. Trace Impact
This is the most “graph walking” part of the current playbook. Cortex walks outward from completeTask and finds related code. In your generated evidence, Cortex found impact through the task store, task policy, and task events. It also marked the target as higher risk because completion publishes events that reach subscriber paths.

```bash
node cli/index.js trace-impact "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --direction both
```

Inspect:

- `directImpact`
- `indirectImpact`
- `requiredContext`
- `riskLevel`
- `warnings`

## 4. Build Capability-Gated Context
This creates a bounded packet of context for an agent: files, symbols, graph edges, artifacts, and optional memory. The important thing is that Cortex is not saying “read the whole repo.” It is saying “for this task, here is the relevant graph-shaped context you are allowed to use.”

```bash
node cli/index.js context "change task completion behavior" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/capabilities/planner-full.json \
  --out examples/task-service/.cortex/context/task-change.json
```

Inspect:

```txt
examples/task-service/.cortex/context/task-change.json
examples/task-service/.cortex/context/authorization-audit.jsonl
```

To see policy exclusions, use the restricted token:

```bash
node cli/index.js context "change task completion behavior" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/capabilities/restricted.json \
  --out examples/task-service/.cortex/context/restricted-task-change.json
```

## 5. Demonstrate Policy Blocking
With the read-only token, Cortex allowed inspection but blocked mutation planning. Your blocked proposal showed missing grants for trace_impact and propose_patch. This proves Cortex can prevent an agent from moving from “understand” to “plan a change” without the right authority.

The read-only token can read context but cannot propose patches.

```bash
node cli/index.js propose "change task completion behavior" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/capabilities/read-only.json \
  --out-dir examples/task-service/.cortex/proposals
```

Expected result:

```txt
type: policy_blocked
```

Inspect the generated proposal's `evidence.json`; it includes authorization denial evidence.

## 6. Create A Valid Proposal Directory
With the full planner token, Cortex creates reviewable proposal artifacts: request, context, evidence, verification, approval stub, and proposed memory. This is a structured handoff bundle, not an automatic patch.

```bash
node cli/index.js propose "change task completion behavior" \
  --target "$TARGET" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/capabilities/planner-full.json \
  --out-dir examples/task-service/.cortex/proposals
```

Expected files:

```txt
examples/task-service/.cortex/proposals/<proposal-id>/request.json
examples/task-service/.cortex/proposals/<proposal-id>/context-pack.json
examples/task-service/.cortex/proposals/<proposal-id>/evidence.json
examples/task-service/.cortex/proposals/<proposal-id>/verification.json
examples/task-service/.cortex/proposals/<proposal-id>/approval.json
examples/task-service/.cortex/proposals/<proposal-id>/memory-update.proposed.json
```

## 7. Approve The Proposal
Editing approval.json is the human gate. Cortex requires explicit approval before durable memory can be accepted.

Open:

```txt
examples/task-service/.cortex/proposals/<proposal-id>/approval.json
```

Set:

```json
{
  "proposal_id": "<proposal-id>",
  "status": "approved",
  "decision": "approved",
  "decision_id": "approval_<proposal-id>",
  "decided_by": "human:example",
  "decided_at": "2026-05-01T00:00:00.000Z",
  "notes": "Approved for playbook demonstration."
}
```

## 8. Accept Approved Memory
Approved proposal knowledge gets written into durable memory. This is not generic chat history; it is reviewed repo guidance tied to a proposal and decision.

```bash
node cli/index.js memory accept <proposal-id> \
  --proposals examples/task-service/.cortex/proposals \
  --memory examples/task-service/.cortex/memory
```

Inspect:

```txt
examples/task-service/.cortex/memory/accepted-memory.jsonl
examples/task-service/.cortex/proposals/<proposal-id>/memory-accepted.json
```

## 9. Rehydrate Approved Memory Into Context
A later context pack can include scoped approved memory. That is the start of Cortex carrying reviewed learning forward across runs.

```bash
node cli/index.js context "review task completion behavior" \
  --graph examples/task-service/.cortex/graph \
  --capability examples/task-service/capabilities/planner-full.json \
  --memory examples/task-service/.cortex/memory \
  --out examples/task-service/.cortex/context/review-task-change.json
```

Inspect:

```txt
examples/task-service/.cortex/context/review-task-change.json
```

Look for:

```txt
included.memory
```

## Cleanup

Generated Cortex output is ignored by git:

```bash
rm -rf examples/task-service/.cortex
```

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
