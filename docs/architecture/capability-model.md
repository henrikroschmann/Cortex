# Capability Model

## Purpose

The capability model turns Cortex from repository intelligence into controlled agent authority.

## Core idea

Agents never get generic repo access.

They receive explicit, scoped, revocable capabilities.

A capability answers:

```txt
Who may do what, to which resource, under which constraints, with what proof?
```

## Mapping to current graph

Current graph artifacts should become the source of resource identity:

| Capability concept | Current artifact |
|---|---|
| file resource | graph node |
| symbol resource | graph node |
| dependency/resource relation | graph edge |
| lookup/index | graph indexes |
| graph freshness | graph manifest |
| impact scope | trace-impact result |

## Resource node example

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

## Operation model

Operations are engineering actions:

- read,
- summarize,
- inspect_dependencies,
- trace_impact,
- propose_patch,
- modify_file,
- create_test,
- run_test,
- run_build,
- run_benchmark,
- create_tool_spec,
- create_generated_tool,
- propose_memory_update,
- open_pr.

## Capability token example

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
      "operation": "trace_impact",
      "resources": [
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
    "npm test",
    "dotnet test"
  ],
  "human_approval_required": true
}
```

## Current runtime checkpoint

The current workspace implements capability-gated context generation and proposal operation authorization before enforcing all tool use.

Context pack builder asks:

```txt
Can actor read this graph node or artifact?
If no, exclude it and record the reason.
```

Artifact references in context packs are marked `available_if_authorized`; the runtime does not hydrate those artifact paths automatically.

Proposal generation asks:

```txt
Can actor trace_impact on this target?
Can actor propose_patch for this target/file scope?
If no, return a policy_blocked proposal with denial evidence.
```
