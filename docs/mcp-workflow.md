# Cortex MCP Workflow Guide

This document outlines how an MCP-capable AI agent such as Claude Code, Cline, Roo Code, or Claude Desktop interacts with Cortex via the MCP server to achieve the same goals as the CLI workflow, but autonomously and efficiently.

## Core Philosophy

The MCP server enforces **Tier Isolation**. An agent does not manually read large files like `repo-full.xml`. Instead, it uses tools to route its intent, load the minimal necessary context, and follow structured internal skills.

## 1. Analyze the Repository

When the agent first enters the repository, it ensures the intelligence artifacts are present and fresh.

**Tool Call:**
```json
{
  "method": "analyze_repo",
  "params": {
    "repoPath": "."
  }
}
```
*The server orchestrates the background analysis process and returns success when the `.cortex/` artifacts are ready.*

## 2. Understand the Architecture

Instead of blindly searching for architecture files, the agent asks Cortex to route the task.

**Step 1: Route Task**
**Tool Call:**
```json
{
  "method": "route_task",
  "params": {
    "task": "Give me an overview of the system architecture",
    "mode": "plan"
  }
}
```
*Result: Cortex selects `tier-1-orient` and suggests the `architecture-review` skill.*
The returned payload also includes budget metadata that the agent can use to decide whether a tier is safe for constrained local inference.

**Step 2: Load Context**
**Tool Call:**
```json
{
  "method": "load_context",
  "params": {
    "tier": "tier-1-orient"
  }
}
```
*Result: The server returns the parsed contents of `repo_architecture.md`, `manifest.json`, and `repo_entrypoints.json`. The agent now understands the system without blowing out its context window.*

**Optional Step: Check Context Budget**
**Tool Call:**
```json
{
  "method": "get_context_budget",
  "params": {
    "tier": "tier-4-review"
  }
}
```
*Result: Cortex returns token, size, downgrade, and escalation guidance for the selected tier.*

## 3. Find Feature Flags

The agent uses specialized skills to investigate specific patterns.

**Step 1: Get Skill with Context**
**Tool Call:**
```json
{
  "method": "get_skill_with_context",
  "params": {
    "skillId": "feature-flag-blast-radius-audit",
    "task": "Find all feature flags and list their blast radius",
    "mode": "plan"
  }
}
```
*Result: Cortex returns the specific instructions for auditing feature flags, combined with the relevant context tier artifacts. The instructions guide the agent on how to use `trace_impact` for deep graph analysis of specific flags.*

**Step 2: Trace Impact**
**Tool Call:**
```json
{
  "method": "trace_impact",
  "params": {
    "symbol": "FeatureFlag:NewCheckoutFlow",
    "direction": "both"
  }
}
```

## 4. Plan and Implement a New Feature

The MCP server provides stateful session tracking and native feature planning tools.

**Step 1: Create a Session**
**Tool Call:**
```json
{
  "method": "create_session",
  "params": {
    "metadata": { "goal": "Add reminder notification worker" }
  }
}
```

**Step 2: Plan the Feature**
**Tool Call:**
```json
{
  "method": "plan_feature",
  "params": {
    "task": "Add reminder notification worker",
    "target": "NotificationService"
  }
}
```
*Result: Cortex generates a structured feature plan including implementation slices, contract risks, and test gaps.*

**Step 3: Advance the Session**

**Step 3: Execute and Submit Results**
The agent reads the instructions, writes the code in its own runtime environment, and logs the result.
**Tool Call:**
```json
{
  "method": "submit_node_result",
  "params": {
    "sessionId": "<id>",
    "nodeId": "implementation_step_1",
    "result": { "status": "success", "files_changed": ["src/workers/reminder.js"] }
  }
}
```

**Step 4: Request Human Approval**
Before finalizing, the agent can pause and request human sign-off via the MCP protocol.
**Tool Call:**
```json
{
  "method": "request_approval",
  "params": {
    "sessionId": "<id>",
    "proposalId": "proposal_1",
    "reason": "Ready to deploy new worker, requesting architectural review."
  }
}
```

## 3090-First Notes

- Prefer routed tiers over manual full-pack reads.
- Treat `tier-4-review` as a deliberate review bundle, not the default implementation path.
- Treat `tier-5-full` as explicit escalation only.
- In local workflows, favor sequential tool execution and bounded context over large prompt bundles.
