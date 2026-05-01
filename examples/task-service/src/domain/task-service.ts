import { saveTask, findTaskById, listTasksForOwner } from "../db/task-store";
import { publishTaskCompleted, publishTaskCreated } from "../events/task-events";
import { assertCanCompleteTask, assertValidTitle } from "./task-policy";

export type TaskStatus = "open" | "completed";

export type Task = {
  id: string;
  title: string;
  owner: string;
  status: TaskStatus;
  completedBy?: string;
};

export function createTask(title: string, createdBy: string): Task {
  assertValidTitle(title);

  const task: Task = {
    id: `task-${title.toLowerCase().replace(/\W+/g, "-")}`,
    title,
    owner: createdBy,
    status: "open",
  };

  saveTask(task);
  publishTaskCreated(task);
  return task;
}

export function completeTask(taskId: string, completedBy: string): Task {
  const task = findTaskById(taskId);
  assertCanCompleteTask(task, completedBy);

  const completedTask: Task = {
    ...task,
    status: "completed",
    completedBy,
  };

  saveTask(completedTask);
  publishTaskCompleted(completedTask);
  return completedTask;
}

export function getTaskSummary(taskId: string) {
  const task = findTaskById(taskId);
  return {
    id: task.id,
    title: task.title,
    owner: task.owner,
    status: task.status,
  };
}

export function listOwnerTasks(owner: string) {
  return listTasksForOwner(owner).map(task => getTaskSummary(task.id));
}
