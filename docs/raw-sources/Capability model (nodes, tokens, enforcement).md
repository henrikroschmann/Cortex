Yes. Here is the model I would design.

# Cortex Capability Model

Core idea:

> Agents never get “repo access”.
> They receive explicit, scoped, revocable capabilities.

A capability answers:

```txt
Who may do what, to which resource, under which constraints, with what proof?
```

---

# 1. Core entities

```txt
Actor
  ↓ receives
Capability Token
  ↓ grants access to
Resource Node
  ↓ through
Tool / Operation
  ↓ controlled by
Policy + Guard + Verification
```

---

# 2. Node model

## Resource nodes

```json
{
  "id": "res:file:src/DeviceService/Handlers/UpdateDeviceHandler.cs",
  "type": "file",
  "path": "src/DeviceService/Handlers/UpdateDeviceHandler.cs",
  "language": "csharp",
  "owner": "team:iceberg",
  "classification": "source-code",
  "tags": ["device", "handler", "write-sensitive"]
}
```

Other node types:

```txt
repo
project
file
symbol
service
api_contract
database_table
event_stream
test
benchmark
architecture_rule
decision_record
generated_tool
memory_entry
```

Example symbol node:

```json
{
  "id": "res:symbol:DeviceService.UpdateDeviceHandler.Handle",
  "type": "symbol",
  "file": "src/DeviceService/Handlers/UpdateDeviceHandler.cs",
  "kind": "method",
  "owner": "team:iceberg",
  "risk": "medium",
  "capability_domain": "device.write"
}
```

---

# 3. Operation model

Operations are not generic CRUD. They are engineering actions.

```txt
read
summarize
inspect_dependencies
propose_patch
modify_file
create_test
run_test
run_build
run_benchmark
create_tool_spec
create_generated_tool
update_memory
update_policy
open_pr
```

Each operation has a risk level.

```json
{
  "operation": "modify_file",
  "risk": "high",
  "requires_verification": true,
  "requires_human_approval": true
}
```

---

# 4. Capability token

A capability token is a signed permission object.

```json
{
  "token_id": "cap_01HX...",
  "actor": "agent:cortex-planner",
  "issued_by": "human:henrik",
  "issued_at": "2026-05-01T12:00:00Z",
  "expires_at": "2026-05-01T13:00:00Z",

  "grants": [
    {
      "operation": "read",
      "resources": [
        "res:file:src/DeviceService/**",
        "res:symbol:DeviceService.*"
      ]
    },
    {
      "operation": "propose_patch",
      "resources": [
        "res:file:src/DeviceService/**"
      ]
    }
  ],

  "constraints": {
    "max_files_changed": 5,
    "max_diff_lines": 300,
    "allowed_paths": [
      "src/DeviceService/**",
      "tests/DeviceService.Tests/**"
    ],
    "denied_paths": [
      "**/secrets/**",
      "**/*.env",
      "**/appsettings.Production.json"
    ],
    "network": "deny",
    "shell": "deny",
    "memory_write": "deny"
  },

  "verification_required": [
    "dotnet build",
    "dotnet test"
  ],

  "human_approval_required": true
}
```

Important: the agent does not “decide” it has access.
The runtime checks the token before every tool call.

---

# 5. Capability classes

## Read capability

```json
{
  "name": "repo.read.device-service",
  "operations": ["read", "summarize", "inspect_dependencies"],
  "resources": ["src/DeviceService/**"],
  "risk": "low"
}
```

## Patch proposal capability

```json
{
  "name": "repo.propose.device-service.patch",
  "operations": ["propose_patch"],
  "resources": ["src/DeviceService/**", "tests/DeviceService.Tests/**"],
  "risk": "medium",
  "requires": ["repo.read.device-service"]
}
```

## Write workspace capability

Not write-to-main. Only write to sandbox branch/worktree.

```json
{
  "name": "workspace.write.sandbox",
  "operations": ["modify_file", "create_test"],
  "resources": ["workspaces/cortex-run-*/**"],
  "risk": "high",
  "constraints": {
    "branch_prefix": "cortex/",
    "no_main_branch": true
  }
}
```

## Verification capability

```json
{
  "name": "verify.dotnet",
  "operations": ["run_build", "run_test"],
  "resources": ["repo:current"],
  "risk": "medium",
  "constraints": {
    "network": "deny",
    "timeout_seconds": 600
  }
}
```

## Memory update capability

This should be very restricted.

```json
{
  "name": "memory.propose-update",
  "operations": ["propose_memory_update"],
  "resources": [".cortex/memory/**"],
  "risk": "high",
  "human_approval_required": true
}
```

The agent may propose memory.
Only approved outcomes become memory.

---

# 6. Enforcement layers

You need four enforcement points.

## 1. Context enforcement

Before the prompt is built:

```txt
Can this actor read these files/symbols?
```

If no capability, the context engine must not include it.

## 2. Tool enforcement

Before every tool call:

```txt
Can this actor invoke this tool with these arguments?
```

Example:

```txt
Tool: modify_file
Path: src/Auth/LoginHandler.cs
Capability: device-service only

Result: DENY
```

## 3. Patch enforcement

Before diff is accepted:

```txt
Does the generated diff stay inside scope?
Does it exceed max files?
Does it touch denied paths?
Does it require extra approval?
```

## 4. Memory enforcement

Before `.cortex/memory` changes:

```txt
Was this based on a human decision?
Was the proposal accepted/rejected?
Is there verification evidence?
```

No evidence → no memory update.

---

# 7. Runtime decision algorithm

```csharp
public sealed record CapabilityDecision(
    bool Allowed,
    string Reason,
    IReadOnlyList<string> RequiredApprovals);

public interface ICapabilityAuthorizer
{
    CapabilityDecision Authorize(
        Actor actor,
        Operation operation,
        ResourceRef resource,
        ToolInvocation? invocation = null);
}
```

Simple rule:

```txt
allow only if:
  token is valid
  actor matches
  operation is granted
  resource matches scope
  constraints pass
  policy does not deny
  required verification/approval is satisfied
```

Deny-by-default.

---

# 8. Policy precedence

Policy must override tokens.

```txt
Global deny
  > repo policy
  > team policy
  > issued token
  > agent request
```

Example:

```json
{
  "policy_id": "policy:no-production-secret-access",
  "effect": "deny",
  "operations": ["read", "modify_file", "summarize"],
  "resources": [
    "**/*.env",
    "**/appsettings.Production.json",
    "**/secrets/**"
  ],
  "applies_to": ["agent:*"]
}
```

Even if a token accidentally grants access, policy blocks it.

---

# 9. Tool-as-capability design

Every tool declares required capabilities.

```json
{
  "tool": "cortex.modifyFile",
  "requires": [
    {
      "operation": "modify_file",
      "resource_arg": "path"
    }
  ],
  "side_effect": "writes_workspace",
  "risk": "high"
}
```

Tool call:

```json
{
  "tool": "cortex.modifyFile",
  "args": {
    "path": "src/DeviceService/Handlers/UpdateDeviceHandler.cs",
    "patch": "..."
  }
}
```

Runtime resolves:

```txt
path → resource node
operation → modify_file
actor → agent:cortex-patcher
token → cap_01HX...
policy → allow/deny
```

---

# 10. Suggested `.cortex` structure

```txt
.cortex/
  manifest.json

  graph/
    resources.jsonl
    relations.jsonl

  capabilities/
    roles/
      planner.json
      patcher.json
      verifier.json
      toolsmith.json
    grants/
      active/
      expired/
    policies/
      global-deny.json
      repo-policy.json
      memory-policy.json

  tools/
    registry.json
    generated/
      pending/
      approved/

  memory/
    accepted-patterns.jsonl
    rejected-proposals.jsonl
    failures.jsonl
    decisions.jsonl

  proposals/
    <proposal-id>/
      request.json
      capability-token.json
      context-pack.json
      proposed.patch
      verification.json
      approval.json
      memory-update.proposed.json
```

---

# 11. Agent roles

## Cortex Reader

```txt
Can read and summarize.
Cannot write.
Cannot update memory.
Cannot run shell.
```

## Cortex Planner

```txt
Can inspect repo artefacts.
Can propose plans.
Cannot modify files.
```

## Cortex Patcher

```txt
Can modify sandbox workspace only.
Cannot update memory.
Cannot open PR without verifier result.
```

## Cortex Verifier

```txt
Can run approved build/test/benchmark commands.
Cannot edit code.
```

## Cortex Toolsmith

```txt
Can propose generated tools.
Cannot activate generated tools.
```

## Cortex Memory Curator

```txt
Can propose memory updates.
Only human-approved decisions become durable memory.
```

---

# 12. Example flow

User says:

```txt
Improve the device update handler.
```

System issues temporary token:

```json
{
  "actor": "agent:cortex-planner",
  "grants": [
    {
      "operation": "read",
      "resources": ["src/DeviceService/**", "tests/DeviceService.Tests/**"]
    },
    {
      "operation": "propose_patch",
      "resources": ["src/DeviceService/**"]
    }
  ],
  "expires_in_minutes": 30
}
```

Planner creates plan.

Patcher receives separate token:

```json
{
  "actor": "agent:cortex-patcher",
  "grants": [
    {
      "operation": "modify_file",
      "resources": ["workspaces/cortex-run-123/**"]
    }
  ],
  "constraints": {
    "max_files_changed": 3
  }
}
```

Verifier runs tests.

Human approves.

Only then:

```txt
memory update allowed
```

---

# 13. The most important rule

This is the foundation:

```txt
No capability = no context.
No context = no reasoning.
No verification = no trust.
No human approval = no memory.
```

That is the whole system.

---

# 14. What this gives you

This turns Cortex from “repo AI assistant” into:

> A capability-oriented control plane for AI-assisted software development.

That is much stronger.

The unique thing is not that the agent can code.

The unique thing is that the agent’s **knowledge, authority, memory, and actions are all explicitly scoped and auditable**.
