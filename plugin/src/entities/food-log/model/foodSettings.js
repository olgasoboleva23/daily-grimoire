// Food mark definitions and the task linked to the training column.
import { DbModel } from "#/shared/db/dbModel.js";
import { eq, isNotNull } from "drizzle-orm";
import { food_settings as settings, food_marks as marks } from "#/shared/db/tables.js";

export const DEFAULT_MARKS = [
  { id: 1, icon: "🍫", name: "какао" },
  { id: 2, icon: "🥛", name: "молоко" },
  { id: 3, icon: "🥛↓", name: "безлактозное молоко" },
];

export class FoodSettings extends DbModel {
  static scope = "food-settings";
  static table = settings;

  static activeMarks(orm) {
    return orm.select({ id: marks.id, icon: marks.icon, name: marks.name }).from(marks)
      .where(isNotNull(marks.position)).orderBy(marks.position).all();
  }

  static readAll(orm) {
    const row = orm.select({ task: settings.training_task_id }).from(settings)
      .where(eq(settings.id, 1)).get();

    const marks = this.activeMarks(orm);

    return new FoodSettings({ marks, ...(row?.task != null && { task: row.task }) }, 1);
  }

  get marks() { return this.record.marks ?? DEFAULT_MARKS; }
  get task() { return this.record.task; }
}
