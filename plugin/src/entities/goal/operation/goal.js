// Save the edited goal and the task links that changed in its window in one transaction.
import { eq, sql } from "drizzle-orm";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { ok } from "#/shared/lib/check.js";
import { goals } from "#/shared/db/tables.js";
import { nextPosition } from "#/shared/db/query.js";
import * as contract from "../contract/goal.js";
import { Goal } from "../model/goal.js";

class GoalOperations extends RecordOperations {
  changedRecordMessage = "the goal changed meanwhile: open its window again";
  missingRecordMessage = "that goal is gone";

  current(id, before) {
    const goal = Goal.find(id);
    const check = this.checkRecord(goal?.record, ok, { before });

    return check.valid || this.say(check.problem);
  }

  persist(id, fields, before, linkTasks) {
    return this.apply(contract.goal(fields), value => Goal.transaction(() => {
      const { perWeek, ...record } = contract.goalRecord(value);
      const values = { ...record, per_week: perWeek ?? null };

      if (id == null) {
        const inserted = Goal.insert(goals)
          .values({ ...values, key: value.key, position: nextPosition(goals) })
          .onConflictDoUpdate({ target: goals.key, setWhere: eq(goals.is_deleted, true),
            set: { ...values, position: sql`excluded.position`, is_deleted: false } })
          .returning({ id: goals.id }).get();

        if (!inserted) return this.say("that goal key is taken");
      } else {
        if (!this.current(id, before)) return false;
        Goal.updateTable(goals).set(values).where(eq(goals.id, id)).run();
      }

      return !linkTasks || linkTasks();
    }, linkTasks ? ["goals", "tasks"] : "goals"));
  }

  addGoal = (values, linkTasks) => this.persist(null, values, undefined, linkTasks);

  saveGoal = (id, values, before, linkTasks) =>
    this.persist(id, { ...values, key: before.key }, before, linkTasks);

  deleteGoal = (id, before) => Goal.transaction(() => {
    if (!this.current(id, before)) return false;
    Goal.updateTable(goals).set({ is_deleted: true }).where(eq(goals.id, id)).run();
    return true;
  });
}

export const { addGoal, saveGoal, deleteGoal } = new GoalOperations(Goal);
