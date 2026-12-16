// Save the edited goal and its selected task in one transaction.
import { t } from "#/shared/i18n/index.js";
import { and, eq, ne, sql } from "drizzle-orm";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { ok } from "#/shared/lib/check.js";
import { nextPosition, goals, tasks } from "#/shared/db/index.js";
import { GoalContract } from "../contract/goal.js";
import { Task } from "#/entities/task/@x/goal.js";
import { Goal } from "../model/goal.js";

class GoalOperations extends RecordOperations {
  changedRecordMessage = t("widgets.goals.changed");
  missingRecordMessage = t("widgets.goals.gone");

  current(id, before) {
    const goal = Goal.find(id);
    const check = this.checkRecord(goal?.record, ok, { before });

    return check.valid || this.say(check.problem);
  }

  persist(id, result, before, taskId) {
    return this.apply(result, ({ key, ...values }) => Goal.transaction(() => {
      if (taskId !== undefined && taskId !== before?.taskId) {
        if (taskId != null) {
          const available = Task.select({ id: tasks.id })
            .where(and(eq(tasks.id, taskId), eq(tasks.is_archived, false))).get();
          const taken = Goal.select({ id: goals.id })
            .where(and(eq(goals.task_id, taskId), ne(goals.key, key))).get();

          if (!available || taken) return this.say(t("planning.tasks.goalLinkChanged"));
        }

        values.task_id = taskId;
      }

      if (id == null) {
        const inserted = Goal.insert()
          .values({ ...values, key, position: nextPosition(Goal) })
          .onConflictDoUpdate({ target: goals.key, setWhere: eq(goals.is_deleted, true),
            set: { ...values, position: sql`excluded.position`, is_deleted: false } })
          .returning({ id: goals.id }).get();

        if (!inserted) return this.say(t("widgets.goals.keyTaken"));
      } else {
        if (!this.current(id, before)) return false;
        return Goal.updateChanged(id, values, {
          ...before, per_week: before.perWeek, task_id: before.taskId,
        });
      }

      return true;
    }, taskId !== undefined ? ["goals", "tasks"] : "goals"));
  }

  addGoal = (values, taskId) => this.persist(null, GoalContract.create(values), undefined, taskId);

  saveGoal = (id, values, before, taskId) =>
    this.persist(id, GoalContract.update(values, before), before, taskId);

  deleteGoal = (id, before) => Goal.transaction(() => {
    if (!this.current(id, before)) return false;
    return Goal.update(id, { is_deleted: true });
  });
}

export const { addGoal, saveGoal, deleteGoal } = new GoalOperations(Goal);
