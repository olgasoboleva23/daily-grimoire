// Food preferences and ordered mark definitions. An empty database uses the defaults.
import { eq } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { food_settings as settings, food_marks as marks } from "#/shared/db/tables.js";
import { FoodSettings } from "../foodSettings.js";

class FoodPreferences {
  read(orm) {
    const row = orm.select().from(settings).where(eq(settings.id, 1)).get();

    if (!row) return {};
    return {
      marks: orm.select({ tag: marks.tag, icon: marks.icon, name: marks.name }).from(marks)
        .orderBy(marks.position).all().map(mark =>
          Object.fromEntries(Object.entries(mark).filter(([, value]) => value !== null))),
      ...(row.training_task_id !== null && { task: row.training_task_id }),
    };
  }

  save(orm, record, previous = {}) {
    const training_task_id = record.task ?? null;
    orm.insert(settings).values({ id: 1, training_task_id })
      .onConflictDoUpdate({ target: settings.id, set: { training_task_id } }).run();
    if (record.marks === previous.marks && previous.marks !== undefined) return;
    orm.delete(marks).run();
    new FoodSettings(record).marks.forEach((mark, position) =>
      orm.insert(marks).values({ ...mark, position }).run());
  }

  edit(change) {
    return Collection.write("food-settings", ({ orm }) => {
      const previous = this.read(orm);

      this.save(orm, change(previous), previous);
      return true;
    });
  }
}

export const food = new FoodPreferences();

export const readFoodSettings = () =>
  Collection.read(({ orm }) => new FoodSettings(food.read(orm)));

export const readMarks = async () => (await readFoodSettings()).marks;
