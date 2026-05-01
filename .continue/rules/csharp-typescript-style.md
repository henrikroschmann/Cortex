# C# and TypeScript Style Rules

These rules apply when working on C#, TypeScript, JavaScript, React, tests, build scripts, and repository tooling.

## Core principles

Prefer code that is:

- readable
- explicit
- testable
- boring where possible
- easy to debug
- easy to change safely
- consistent with the surrounding codebase

Do not introduce clever abstractions unless they reduce real complexity.

Do not rewrite working code broadly unless the task explicitly asks for refactoring.

Follow local repository conventions over generic style preferences.

---

# Evidence-first coding

Before changing code, inspect the surrounding implementation.

Use existing patterns for:

- file layout
- naming
- dependency injection
- error handling
- logging
- tests
- async behavior
- configuration
- feature flags
- package/module boundaries

Do not invent project conventions.

If the repository has conflicting conventions, prefer the convention closest to the file being edited.

If behavior is unclear, make the smallest safe change and document the uncertainty.

---

# C# rules

## Language style

Prefer modern C# where it improves clarity, but do not force modern syntax into older codebases.

Use:

- clear names
- small methods
- explicit domain concepts
- `async`/`await` correctly
- nullable reference types correctly if enabled
- `CancellationToken` where the surrounding code uses it
- guard clauses for invalid input
- immutable data where practical
- dependency injection consistent with the project

Avoid:

- large god methods
- hidden side effects
- unnecessary reflection
- unnecessary dynamic typing
- swallowing exceptions
- `async void` except for event handlers
- `.Result` / `.Wait()` on tasks
- fire-and-forget tasks without explicit lifecycle/error handling
- broad catch blocks without logging or recovery
- leaking persistence models into API/domain boundaries unless already standard

## Async and task handling

Use `async` all the way.

Do not block on async code.

Prefer:

```csharp
await SomeOperationAsync(cancellationToken);
````

Avoid:

```csharp
SomeOperationAsync().Result;
SomeOperationAsync().Wait();
Task.Run(async () => ...);
```

Do not introduce background work unless ownership, cancellation, error handling, and observability are clear.

For request/response APIs, use `202 Accepted` only when work genuinely continues asynchronously after the request is accepted.

## Error handling

Preserve existing exception semantics.

Do not hide failures.

When adding error handling, include enough context for debugging.

Prefer domain-specific exceptions only if the project already uses them.

Avoid returning `null` to signal errors unless the existing API does that.

## Logging

Use the repository’s existing logging abstraction.

Log actionable context, not noise.

Do not log secrets, tokens, credentials, PII, or large payloads.

Prefer structured logging if the project uses it.

Example:

```csharp
_logger.LogWarning(
    "Failed to process device update for tenant {TenantId} and device {DeviceId}",
    tenantId,
    deviceId);
```

## LINQ and collections

Use LINQ when it improves readability.

Avoid dense LINQ chains when simple loops are clearer.

Be careful with multiple enumeration.

Materialize intentionally with `ToList()` or `ToArray()` only when needed.

For large data sets, consider streaming, batching, indexes, and database-side filtering.

## Database and SQL

Do not introduce inefficient database access patterns.

Watch for:

* N+1 queries
* unnecessary full table scans
* missing indexes
* unbounded result sets
* large in-memory joins
* implicit transactions
* long-running transactions
* read/write operations in read-only transactions
* non-idempotent retry behavior

For SQL changes, state expected impact on:

* reads
* writes
* indexes
* locks
* transaction duration
* migration safety
* rollback

Do not change schema or migration behavior without explaining compatibility and deployment order.

## Event-driven code

For commands/events/consumers, always consider:

* idempotency
* retries
* duplicate delivery
* ordering
* dead-letter behavior
* observability
* contract compatibility
* consumer impact
* projection freshness
* failure-after-commit scenarios

Do not assume exactly-once delivery.

Do not treat eventual consistency as safe without identifying stale-read impact.

## Tests

When changing behavior, add or update tests where practical.

Prefer focused tests that prove:

* happy path
* boundary cases
* failure cases
* idempotency/retry behavior where relevant
* compatibility behavior for contracts/events

Do not delete tests just to make a change pass.

If tests cannot be added, explain why and recommend follow-up coverage.

---

# TypeScript rules

## Language style

Prefer TypeScript that is strongly typed, readable, and locally consistent.

Use:

* explicit domain types
* narrow interfaces
* discriminated unions where useful
* `unknown` over `any` for untrusted input
* `readonly` where it improves intent
* clear async handling
* small pure functions where practical

Avoid:

* unnecessary `any`
* type assertions that hide real uncertainty
* giant utility types
* untyped object bags
* mutation-heavy code unless existing style requires it
* silent fallbacks that hide errors

## Type safety

Do not weaken types to make code compile.

Avoid:

```ts
as any
// @ts-ignore
// @ts-expect-error
```

unless there is a clear, documented reason.

Prefer validating unknown data at boundaries.

If schemas exist, align runtime validation and TypeScript types where practical.

## Async and promises

Always handle promises.

Use:

```ts
await doWork();
```

Avoid unhandled promises:

```ts
doWork();
```

unless explicitly intentional and safely handled.

For intentional fire-and-forget behavior, document ownership and error handling.

## Errors

Preserve existing error handling style.

Do not swallow errors silently.

For command-line tools, provide actionable error messages.

For libraries, do not call `process.exit` deep inside reusable code unless the project already follows that pattern.

## Node.js and CLI code

For CLI/tooling code:

* separate parsing from execution where practical
* keep command handlers small
* validate inputs early
* return clear exit behavior
* write deterministic artifacts
* avoid hidden global state
* avoid surprising filesystem writes
* make generated paths explicit

When generating files, make the producer, schema, and consumer clear.

## React rules

For React/TSX:

* prefer function components
* keep components small
* avoid unnecessary state
* derive state where practical
* use stable keys
* avoid prop drilling if local composition is cleaner
* avoid premature global state
* handle loading, empty, and error states
* keep side effects inside appropriate hooks

Do not introduce a state-management library unless the task explicitly requires it.

Do not introduce UI libraries unless already used or explicitly requested.

## Tests

Use the repository’s existing test framework and style.

Prefer tests that validate observable behavior over implementation details.

For TypeScript tools, include tests for:

* input parsing
* path resolution
* generated artifacts
* schema compatibility
* failure cases
* regression cases

---

# Cross-language architecture rules

When C# and TypeScript interact through APIs, events, schemas, generated artifacts, or CLI output, preserve contract compatibility.

For cross-language changes, identify:

* producer
* consumer
* contract file or schema
* generated artifact
* versioning requirement
* backward compatibility impact
* tests required

Do not change shared contracts without a migration plan.

---

# Performance rules

Be cautious with changes that affect:

* hot paths
* large repositories
* large database tables
* event consumers
* CLI scans
* graph generation
* filesystem traversal
* JSON serialization
* schema validation

Prefer bounded work.

Avoid unbounded recursion, unbounded globbing, and loading huge files into memory unless clearly acceptable.

For repository analysis tools, avoid reading generated folders such as:

* `node_modules`
* `bin`
* `obj`
* `dist`
* `build`
* `.git`
* `.next`
* `coverage`

unless explicitly required.

---

# Security and privacy rules

Do not log or expose:

* secrets
* tokens
* credentials
* connection strings
* private keys
* personal data
* raw sensitive payloads

Do not add dependencies casually.

If adding a dependency is necessary, explain:

* why it is needed
* whether a standard-library or existing dependency alternative exists
* runtime impact
* security risk
* maintenance cost

---

# Refactoring rules

Refactor only with a clear goal.

Before refactoring, identify:

* current behavior
* intended behavior
* affected files
* tests that protect the change
* migration risk

Prefer incremental refactors.

Do not mix broad formatting changes with logic changes.

Do not rename public APIs, commands, events, schemas, or exported types without a compatibility plan.

---

# Output discipline

When proposing or making code changes, include:

* files changed
* behavior changed
* tests added or updated
* risks
* verification steps
* unresolved uncertainties

Never claim code was changed unless the tool confirms it.

If a tool edit fails twice, stop retrying and provide a manual patch.

