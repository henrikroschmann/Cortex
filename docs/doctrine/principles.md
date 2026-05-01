# Cortex Principles

## Start From Repository Facts

LLM reasoning must be grounded in deterministic repository artifacts wherever possible.

## The Graph Is The Foundation

The resource graph and trace-impact system bridge repository analysis, context assembly, evidence, and verification.

## Context Is Authority

What an agent can see determines what it can reason about. Context assembly must therefore be governed.

## No Capability Means No Context

Agents should not receive ambient repository access. They should receive explicit, scoped, revocable capabilities.

## No Context Means No Reasoning

If Cortex cannot provide authorized evidence for a claim, the claim must be labeled as missing evidence or assumption.

## No Verification Means No Trust

Generated output is not trusted by default. Deterministic checks and human review establish trust.

## No Human Approval Means No Memory

Durable memory must come from reviewed outcomes, not raw model output or unverified assumptions.

## Policies Override Grants

Deny policies and safety constraints must override broad capability grants.

## Tool Calls Are Capability Use

Every tool invocation in the target architecture is an operation against resources and must be checked before execution.

## Runtime And Documentation Must Not Drift

Documentation must clearly label implemented behavior, partial behavior, planned behavior, historical notes, and target architecture.
