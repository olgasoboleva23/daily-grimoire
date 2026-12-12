// A task definition and the permanent key of its associated goal.
import { eq, getTableColumns } from "drizzle-orm";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { goals, tasks } from "#/shared/db/tables.js";

export class TaskDefinition extends RecordModel {
  static scope = "tasks";
  static table = tasks;

  static readWithGoalKeys(orm, id) {
    return orm.select({ ...getTableColumns(tasks), goal: goals.key }).from(tasks)
      .leftJoin(goals, eq(goals.id, tasks.goal_id))
      .where(id === undefined ? undefined : eq(tasks.id, id)).orderBy(tasks.id).all();
  }
}
