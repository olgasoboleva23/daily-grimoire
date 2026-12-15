// Save the edited goal and its selected task in one transaction.
import { t } from "#/shared/i18n/index.js";
import { and, eq, ne, sql } from "drizzle-orm";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { ok } from "#/shared/lib/check.js";
import { nextPosition, goals, tasks } from "#/shared/db/index.js";
import * as contract from "../contract/goal.js";
import { TaskDefinition } from "#/entities/task/@x/goal.js";
import { Goal } from "../model/goal.js";

class GoalOperations extends RecordOperations {
  changedRecordMessage = t("widgets.goals.changed");
  missingRecordMessage = t("widgets.goals.gone");

  current(id, before) {
    const goal = Goal.find(id);
    const check = this.checkRecord(goal?.record, ok, { before });

    return check.valid || this.say(check.problem);
  }

  persist(id, fields, before, taskId) {
    return this.apply(contract.goal(fields), value => Goal.transaction(() => {
      const { perWeek, ...record } = contract.goalRecord(value);
      const values = { ...record, per_week: perWeek ?? null };

      if (taskId !== undefined && taskId !== before?.taskId) {
        if (taskId != null) {
          const available = TaskDefinition.select({ id: tasks.id })
            .where(and(eq(tasks.id, taskId), eq(tasks.is_archived, false))).get();
          const taken = Goal.select({ id: goals.id })
            .where(and(eq(goals.task_id, taskId), ne(goals.key, value.key))).get();

          if (!available || taken) return this.say(t("planning.tasks.goalLinkChanged"));
        }

        values.task_id = taskId;
      }

      if (id == null) {
        const inserted = Goal.insert()
          .values({ ...values, key: value.key, position: nextPosition(Goal) })
          .onConflictDoUpdate({ target: goals.key, setWhere: eq(goals.is_deleted, true),
            set: { ...values, position: sql`excluded.position`, is_deleted: false } })
          .returning({ id: goals.id }).get();

        if (!inserted) return this.say(t("widgets.goals.keyTaken"));
      } else {
        if (!this.current(id, before)) return false;
        Goal.updateTable().set(values).where(eq(goals.id, id)).run();
      }

      return true;
    }, taskId !== undefined ? ["goals", "tasks"] : "goals"));
  }

  addGoal = (values, taskId) => this.persist(null, values, undefined, taskId);

  saveGoal = (id, values, before, taskId) =>
    this.persist(id, { ...values, key: before.key }, before, taskId);

  deleteGoal = (id, before) => Goal.transaction(() => {
    if (!this.current(id, before)) return false;
    Goal.updateTable().set({ is_deleted: true }).where(eq(goals.id, id)).run();
    return true;
  });
}

export const { addGoal, saveGoal, deleteGoal } = new GoalOperations(Goal);
