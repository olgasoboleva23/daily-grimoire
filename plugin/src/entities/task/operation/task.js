// Merge task records, reorder siblings and move the areas changed by Settings.
import { and, eq, inArray, isNull, notExists, sql } from "drizzle-orm";
import { tasks, task_subtasks as subtasks } from "#/shared/db/tables.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { TaskDefinition } from "../model/taskDefinition.js";
import { Task } from "../model/task.js";
import { TaskEdit } from "../model/taskEdit.js";

class TaskOperations extends RecordOperations {
  saveRecords = (patch, expected = null, tables = null) => {
    if (!tables) return TaskEdit.transaction(edit => this.saveRecords(patch, expected, edit));
    const editsLinks = Object.values(patch).some(change => change === null || change.subtasks);
    const ids = new Set([...Object.keys(patch), ...Object.keys(expected ?? {})]);
    const before = editsLinks ? tables.allRecords()
      : Object.fromEntries([...ids].map(id => [id, tables.record(Number(id))]));
    const all = { ...before };

    if (expected && Object.entries(expected).some(([id, rec]) =>
      !RecordOperations.matches(all[id], rec))) {
      this.say("task record changed, try again");
      return null;
    }

    for (const [id, p] of Object.entries(patch)) {
      if (p === null) delete all[id];
      else all[id] = { ...all[id], ...p };
    }

    for (const [key, p] of Object.entries(patch)) {
      const id = Number(key);
      const added = p?.subtasks?.filter(child => !before[id]?.subtasks?.includes(child));

      if (added?.length && (added.some(child => all[child]?.subtasks?.length)
        || Object.values(all).some(r => r.subtasks?.includes(id)))) {
        this.say("Для подзадачи нельзя создавать подзадачи");
        return null;
      }

      if (p?.subtasks?.some(child => !all[child] ||
        (all[child].archived && !before[id]?.subtasks?.includes(child)) ||
        Task.contains(child, id, key => all[key])) ||
        (p === null && Object.values(all).some(rec => rec.subtasks?.includes(id)))) {
        this.say("Проверьте подзадачи: связь изменилась или образует круг.");
        return null;
      }
    }

    for (const key of Object.keys(patch)) tables.setRecord(Number(key), all[key]);
    return true;
  };

  // The goal and its changed links share a transaction. Leave every other task field alone.
  changeGoalLinks = (transaction, changes) => {
    for (const { id, from, to } of changes) {
      const fromId = TaskDefinition.goalIdFor(transaction, from);
      const toId = TaskDefinition.goalIdFor(transaction, to);
      const updated = transaction.update(tasks).set({ goal_id: toId }).where(and(
        eq(tasks.id, id),
        fromId === null ? isNull(tasks.goal_id) : eq(tasks.goal_id, fromId),
        to ? eq(tasks.is_archived, false) : undefined,
      )).returning({ id: tasks.id }).get();

      if (!updated || (to && from && from !== to))
        return this.say("Связь задачи изменилась. Откройте цель заново.");
    }

    return true;
  };

  moveAreas = (transaction, moves) => {
    if (!moves.size) return 0;
    const cases = [...moves].map(([from, to]) => sql`when ${from} then ${to}`);
    const children = transaction.select({ id: subtasks.child_id }).from(subtasks)
      .where(eq(subtasks.task_id, tasks.id));

    transaction.update(tasks).set({ area: sql`case ${tasks.area} ${sql.join(cases, sql` `)} end` })
      .where(and(inArray(tasks.area, [...moves.keys()]), notExists(children))).run();
    return transaction.get(sql`select changes() as moved`).moved;
  };

  reorderTasks = (siblings, t, to, after) => {
    const target = siblings.indexOf(to);

    if (target < 0) return;
    siblings.splice(target + (after ? 1 : 0), 0, t);
    const order = siblings.map((item, position) => [item.id, { position }]);

    return this.saveRecords(Object.fromEntries(order));
  };
}

export const {
  changeGoalLinks, moveAreas, reorderTasks, saveRecords,
} = new TaskOperations();
