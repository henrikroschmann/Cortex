import type { Task } from "./task-service";

export function assertValidTitle(title: string) {
  if (!title || title.trim().length < 3) {
    throw new Error("Task title must be at least three characters.");
  }
}

export function assertCanCompleteTask(task: Task, completedBy: string) {
  if (task.status === "completed") {
    throw new Error("Task is already completed.");
  }

  if (task.owner !== completedBy) {
    throw new Error("Only the task owner can complete the task.");
  }
}
