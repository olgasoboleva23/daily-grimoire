import { TaskOperations } from "#/entities/task/index.js";

export const tickTask = target => TaskOperations.complete(target);

export const skip = (item, today, api) =>
  TaskOperations.complete(item, { skip: true, today, api });

export const doneOnItsDay = (item, today, api) =>
  TaskOperations.complete(item, { day: item.date, today, api });
