import type { Task } from "../domain/task-service";

const tasks = new Map<string, Task>();

export function saveTask(task: Task) {
  tasks.set(task.id, task);
}

export function findTaskById(taskId: string): Task {
  const task = tasks.get(taskId);
  if (!task) {
    throw new Error(`Task ${taskId} was not found.`);
  }
  return task;
}

export function listTasksForOwner(owner: string): Task[] {
  return [...tasks.values()].filter(task => task.owner === owner);
}

export function clearTasksForTest() {
  tasks.clear();
}
