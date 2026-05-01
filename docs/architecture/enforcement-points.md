# Enforcement Points

## Current state

Cortex v0.0.6 has an initial capability-gated context read implementation, but not complete enforcement across all context reads, proposal operations, tool use, mutations, approvals, and memory updates.

## Target enforcement points

### 1. Context enforcement

Before a file, symbol, graph node, decision, or memory item is included in a context pack:

```txt
authorize(actor, "read", resource)
```

### 2. Tool enforcement

Before a tool runs:

```txt
authorize(actor, operation, resource, toolInvocation)
```

### 3. Patch enforcement

Before a diff is accepted for review:

```txt
check scope
check denied paths
check max files
check max diff lines
check required verification
check required approval
```

### 4. Memory enforcement

Before durable memory is written:

```txt
check human decision
check proposal source
check evidence
check scope
check invalidation
```

## Recommended implementation order

1. context read enforcement,
2. trace-impact authorization,
3. verification command allowlist,
4. patch scope enforcement,
5. memory write enforcement,
6. generated tool activation enforcement.

## Runtime interface

```ts
export type CapabilityDecision = {
  allowed: boolean;
  reason: string;
  requiredApprovals?: string[];
};

export type CapabilityAuthorizer = {
  authorize(input: {
    actor: string;
    operation: string;
    resource: string;
    token?: CapabilityToken;
    invocation?: unknown;
  }): CapabilityDecision;
};
```

## Deny-by-default

If Cortex cannot prove that access is allowed, it must deny access.
