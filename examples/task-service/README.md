# Task Service Example

This is a small TypeScript service used to demonstrate the Cortex v0.1.1 preview workflow.

The example intentionally includes:

- API-like handlers in `src/api/tasks.ts`
- domain behavior in `src/domain/task-service.ts`
- policy checks in `src/domain/task-policy.ts`
- event publishing/subscribing in `src/events/task-events.ts`
- data access in `src/db/task-store.ts`
- test-shaped files in `scenarios/task-service.scenario.ts`

Use this project with the playbook:

```txt
docs/playbooks/cortex-v0.1.1-preview.md
```

Recommended demo target after analysis:

```txt
typescript:src/domain/task-service.ts:completeTask
```
