import { strict as assert } from "node:assert";
import { clearTasksForTest } from "../src/db/task-store";
import { completeTask, createTask, getTaskSummary } from "../src/domain/task-service";
import { subscribeToTaskEvents } from "../src/events/task-events";

export function testTaskCompletionFlow() {
  clearTasksForTest();
  const events: string[] = [];
  subscribeToTaskEvents(event => events.push(event.type));

  const task = createTask("Write playbook", "henrik");
  const completed = completeTask(task.id, "henrik");
  const summary = getTaskSummary(task.id);

  assert.equal(completed.status, "completed");
  assert.equal(summary.status, "completed");
  assert.deepEqual(events, ["task.created", "task.completed"]);
}
