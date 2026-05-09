# Local LLM Gateway Contract

This document defines the operational contract for a local reasoning backend used with Cortex. It is an adapter contract, not a Cortex architecture dependency.

## Purpose

The local runtime sits behind the agent. Cortex produces repository facts, graph-derived context, and workflow metadata. The local runtime produces reasoning and text. These responsibilities must remain separate.

## Supported Runtime Shape

The baseline supported shape is a local model exposed behind a gateway or direct local endpoint with:

- request/response RPC over HTTP or equivalent
- explicit model selection
- system prompt support
- structured output support when available
- tool-calling support when available
- optional thinking/reasoning mode

## Capability Expectations

### Required

- stable request/response API
- bounded prompt submission
- deterministic enough JSON or schema-constrained output for extraction/planning tasks

### Optional but Preferred

- tool calling or function calling
- structured schema output
- model keep-alive / warm-model support
- per-request metadata such as duration or token counters

### Fallback Behavior

- If structured output is unavailable, the agent must use stricter parsing and smaller task scopes.
- If tool calling is unavailable, the agent must treat Cortex tools as external orchestration decisions rather than model-selected tools.
- If thinking mode is unavailable, planning should remain bounded and evidence-first rather than switching to larger raw context.

## Baseline Local Path

The baseline local path for this repo is:

- local model runtime or gateway
- Cortex MCP server for repository intelligence
- Claude Code or another MCP-capable agent as the acting runtime

Operational assumptions for a single 3090:

- keep models warm when possible
- prefer sequential tool use
- avoid routine `tier-5-full` work
- benchmark any optimization middleware before making it the default

## Non-Goals

- Cortex does not embed or own the local runtime
- Cortex does not standardize on one model family
- optimization layers such as Autotune remain optional and benchmark-gated

