import { completeTask, createTask, getTaskSummary } from "../domain/task-service";

export type CompleteTaskRequest = {
  taskId: string;
  completedBy: string;
};

export type CreateTaskRequest = {
  title: string;
  createdBy: string;
};

export async function createTaskHandler(request: CreateTaskRequest) {
  const task = createTask(request.title, request.createdBy);
  return {
    status: 201,
    body: task,
  };
}

export async function completeTaskHandler(request: CompleteTaskRequest) {
  const task = completeTask(request.taskId, request.completedBy);
  return {
    status: 200,
    body: task,
  };
}

export async function getTaskSummaryHandler(taskId: string) {
  return {
    status: 200,
    body: getTaskSummary(taskId),
  };
}
