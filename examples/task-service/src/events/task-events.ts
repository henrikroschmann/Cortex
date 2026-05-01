import type { Task } from "../domain/task-service";

export type TaskEvent = {
  type: "task.created" | "task.completed";
  taskId: string;
  owner: string;
};

const subscribers: Array<(event: TaskEvent) => void> = [];

export function publishTaskCreated(task: Task) {
  publish({
    type: "task.created",
    taskId: task.id,
    owner: task.owner,
  });
}

export function publishTaskCompleted(task: Task) {
  publish({
    type: "task.completed",
    taskId: task.id,
    owner: task.owner,
  });
}

export function subscribeToTaskEvents(handler: (event: TaskEvent) => void) {
  subscribers.push(handler);
}

function publish(event: TaskEvent) {
  for (const subscriber of subscribers) {
    subscriber(event);
  }
}
