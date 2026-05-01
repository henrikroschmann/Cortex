# Cortex Principles

## 1. Start from repository facts

LLM reasoning must be grounded in deterministic repository artifacts wherever possible.

## 2. The graph is the foundation

The resource graph and trace-impact system are the bridge from repository analysis to evidence-first proposals.

## 3. Agents do not get repo access

Agents receive scoped capabilities. They do not receive ambient authority.

## 4. Context is authority

Context assembly must be governed because what an agent can see determines what it can reason about.

## 5. Tool calls are capability use

Every tool invocation must be checked against actor, operation, resource, token, and policy.

## 6. Verification is the trust boundary

Generated output is not trusted. Deterministic checks and human review establish trust.

## 7. Memory must come from outcomes

Durable memory must be based on approved or explicitly rejected outcomes, not raw model output.

## 8. Policies override tokens

Deny policies must override capability grants.

## 9. Runtime and documentation must not drift

Docs must clearly label implemented behavior versus target architecture.

## 10. Model size is not the architecture

Repo ingestion, graph quality, policy enforcement, verification, and developer trust matter more than model size.
