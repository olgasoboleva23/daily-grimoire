// Removed definitions keep their IDs so older product links cannot point to a different mark.
import { eq, inArray, isNotNull } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { food_settings as settings, food_marks as marks } from "#/shared/db/tables.js";
import { FoodSettings } from "../foodSettings.js";

class FoodPreferences {
  marks(orm) {
    return orm.select({ id: marks.id, icon: marks.icon, name: marks.name }).from(marks)
      .where(isNotNull(marks.position)).orderBy(marks.position).all();
  }

  read(orm) {
    const row = orm.select({ task: settings.training_task_id }).from(settings)
      .where(eq(settings.id, 1)).get();

    return { marks: this.marks(orm), ...(row?.task != null && { task: row.task }) };
  }

  writeMarks(orm, next) {
    const current = orm.select().from(marks).where(isNotNull(marks.position)).all();
    const remaining = new Map(current.map(mark => [mark.id, mark]));

    for (const [position, { id, icon, name }] of next.entries()) {
      const old = remaining.get(id);
      remaining.delete(id);
      if (old?.position === position && old.icon === icon && old.name === name) continue;
      const fields = { position, icon, name };
      orm.insert(marks).values({ ...fields, id: id ?? undefined })
        .onConflictDoUpdate({ target: marks.id, set: fields }).run();
    }

    if (remaining.size)
      orm.update(marks).set({ position: null })
        .where(inArray(marks.id, [...remaining.keys()])).run();
  }

  setTrainingTask(task) {
    return Collection.write("food-settings", ({ orm }) => {
      orm.update(settings).set({ training_task_id: task }).where(eq(settings.id, 1)).run();
      return true;
    });
  }

  setMarks(next) {
    return Collection.write("food-settings", ({ orm }) => {
      this.writeMarks(orm, next);
      return true;
    });
  }

  save(orm, record) {
    orm.update(settings).set({ training_task_id: record.task ?? null })
      .where(eq(settings.id, 1)).run();
    this.writeMarks(orm, new FoodSettings(record).marks);
  }
}

export const food = new FoodPreferences();

export const readFoodSettings = () =>
  Collection.read(({ orm }) => new FoodSettings(food.read(orm)));

export const readMarks = () => Collection.read(({ orm }) => food.marks(orm));
