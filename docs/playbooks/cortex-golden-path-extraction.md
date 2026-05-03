# Cortex Golden Path Extraction Playbook

This playbook demonstrates how to extract the repository’s approved engineering recipe for a feature type.

The key insight: **The repo should teach new developers the approved way to build features.**

---

## User Intent

> “What is the approved way to build this kind of feature in this repo?”

This is golden-path mining from memory, graph, and previous implementations.

---

## Focus

- typical file layout
- handler pattern
- test pattern
- event naming
- API style
- error handling
- feature flag style
- logging style
- configuration style

---

## Outputs

- `golden-path/<feature-type>.md`
- `starter-template.patch`
- `checklist.md`
- `anti-patterns.md`

---

## Phase 1: Identify prior approved features

### Step 1.1: Gather approved memory

```bash
ls examples/task-service/.cortex/memory
```

### Step 1.2: Find feature-related memory entries

```bash
cat examples/task-service/.cortex/memory/accepted-memory.jsonl | grep -i "feature\|event\|pattern" | head -40
```

---

## Phase 2: Extract the implementation recipe

### Step 2.1: Identify the feature type

Example: `task completion` feature pattern

### Step 2.2: Extract file layout

```bash
find examples/task-service/src -type f | grep -E "task|event|service|controller" | sort
```

---

## Phase 3: Write the golden path

### Step 3.1: Create the golden path document

```bash
cat > examples/task-service/.cortex/golden-path/task-completion.md <<'EOF'
# Golden Path: Task Completion

## Approved structure
- `src/api/task-controller.ts`
- `src/domain/task-service.ts`
- `src/events/task-events.ts`
- `src/events/task-events.ts`
- `src/tests/task-completion.test.ts`

## Pattern
- Receive command in controller
- Map request to domain DTO
- Execute domain service
- Publish domain event
- Verify event consumer behavior in integration tests

## Logging
- Structured log on request entry/exit
- Correlation ID propagation
- Error logs include taskId and handler name

## Anti-patterns
- Direct DB writes from controller
- Event payloads with UI-only fields
- Silent catch blocks in service layer
EOF
```

---

## Phase 4: Generate starter template and checklist

### Step 4.1: Starter patch

```bash
cat > examples/task-service/.cortex/golden-path/starter-template.patch <<'EOF'
--- /dev/null
+++ b/new-task-feature/src/api/task-controller.ts
@@
+import { TaskService } from "../domain/task-service";
+import { eventPublisher } from "../infrastructure/event-publisher";
+
+export async function completeTask(req, res) {
+  const taskDto = mapRequest(req.body);
+  const task = await TaskService.completeTask(taskDto);
+  await eventPublisher.publishTaskCompleted(task);
+  return res.status(200).json(task);
+}
EOF
```

### Step 4.2: Checklist

```bash
cat > examples/task-service/.cortex/golden-path/checklist.md <<'EOF'
# Golden Path Checklist

- [ ] Controller receives a command and maps request fields
- [ ] Domain service contains business rules
- [ ] Domain event is published from service layer
- [ ] Event consumers are tested
- [ ] Logging includes correlation ID
- [ ] Config is externalized
EOF
```

---

## Why this is unique

- Most tools can generate code, but not a repo-specific approved pattern.
- Cortex combines approved memory, graph structure, and implementation evidence.
- It produces both a template and a checklist for future feature work.

---

## Guardrails

- Keep the golden path narrow to the feature type.
- Distinguish between best practice and repository quirks.
- Review with existing maintainers before applying broadly.

## Current implementation status

This playbook is valid as an evidence-first workflow for the current v0.1.1 CLI surface. Cortex directly supports repository analysis, graph artifacts, impact tracing, capability-gated context packs, skill routing, proposal skeletons, and preview memory/compliance/planning helpers. Any step that implies autonomous patch execution, production MCP server behavior, generated tool activation, or universal shell/patch enforcement remains target architecture unless a runtime file and test prove otherwise.
