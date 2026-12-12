// A dashboard goal has a numeric ID and a permanent key used to group tasks and reminders.
import { and, eq } from "drizzle-orm";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { goals } from "#/shared/db/tables.js";

export class Goal extends RecordModel {
  static table = goals;
  static scope = "goals";
  static columns = { id: goals.id, key: goals.key, name: goals.name, days: goals.days,
    perWeek: goals.per_week, min: goals.min, plan: goals.plan, remind: goals.remind };

  static all(transaction = undefined) {
    return this.read(orm => orm.select(this.columns).from(goals).where(eq(goals.is_deleted, false))
      .orderBy(goals.position).all().map(row => new Goal(row, row.id)), transaction);
  }

  static find(id, transaction) {
    return this.read(orm => {
      const row = orm.select(this.columns).from(goals)
        .where(and(eq(goals.id, id), eq(goals.is_deleted, false))).get();

      return row && new Goal(row, row.id);
    }, transaction);
  }

  get key() { return this.record.key; }
  get name() { return this.record.name; }
  get days() { return this.record.days; }
  get perWeek() { return this.days?.length ? null : this.record.perWeek ?? null; }
  get min() { return this.record.min; }
  get plan() { return this.record.plan; }
  get remind() { return this.record.remind ?? "18:00"; }
  get weeklyTarget() { return this.days?.length ?? this.perWeek ?? 0; }
}
