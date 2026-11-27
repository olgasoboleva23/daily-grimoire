// Seed the same task store used by mounted views and operations.
import { MASTER } from "#/shared/config/index.js";
import { Task } from "#/entities/task/model/task.js";
import { records } from "#/entities/task/model/repository/tasks.js";
import { taskStore } from "#/entities/task/model/store/task.js";

export const setMaster = text => { taskStore.masterItems = Task.itemsFrom(MASTER, text); };
export const setTaskRecords = json => Object.assign(taskStore, records.tasksFrom(json));
