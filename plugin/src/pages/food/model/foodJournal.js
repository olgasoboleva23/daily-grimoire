// Menu choices and weekly rows from the food journal and catalog.
import { addDays, diffDays } from "#/shared/lib/dates.js";
import { t } from "#/shared/i18n/index.js";
import { byName } from "#/shared/lib/find.js";
import { Dish } from "#/entities/dish/index.js";
import { FoodDay } from "#/entities/food-log/index.js";

export class FoodJournal {
  constructor(data) { this.data = data; }

  menu(includeDeleted = false) {
    const data = this.data;
    const icons = new Map(data.marks.map(m => [m.id, m.icon]));
    const items = includeDeleted ? data.items : data.items.filter(i => !i.deleted);
    const dishes = includeDeleted ? data.dishes : data.dishes.filter(d => !d.record.deleted);
    const entries = [...items, ...Dish.list({ items, dishes })];

    return new Map(entries.map(f => {
      const item = { id: f.id, kind: f.ingredients ? "dish" : "product" };

      return [FoodDay.itemKey(item), { ...item,
        name: f.deleted ? t("food.journal.archivedItem", { name: f.name }) : f.name,
        ingredients: f.ingredients?.map(Dish.ingredientText) ?? [],
        marks: f.marks,
        icons: f.marks.map(id => icons.get(id) ?? "").join(""),
      }];
    }));
  }

  choices(frequency) {
    return [...this.menu()].map(([key, item]) => ({ ...item, frequency: frequency.get(key) }))
      .sort((a, b) => (b.frequency?.last ?? "").localeCompare(a.frequency?.last ?? "")
        || (b.frequency?.count ?? 0) - (a.frequency?.count ?? 0) || byName(a, b))
      .map(({ id, kind, name, ingredients, icons, frequency: seen }) =>
        ({ id, kind, name, ingredients, icons, recent: !!seen?.last }));
  }

  week(days) {
    const { marks, log, journals, courses, task } = this.data;
    const byId = this.menu(true);

    return days.map(date => {
      const day = new FoodDay(log[date], log[date]?.id);
      const items = day.eaten.map(meal => {
        const food = byId.get(FoodDay.itemKey(meal));

        return { ...meal, name: food?.name ?? String(meal.id), icons: food?.icons ?? "" };
      });
      const all = day.eaten.flatMap(meal => byId.get(FoodDay.itemKey(meal))?.marks ?? []);

      const running = courses.filter(c => c.course.isRunning(date) || c.days.has(date));

      return {
        date, dayId: day.id, items, note: day.note, noteId: day.record?.noteId ?? null,
        ...(task && { trained: task.days.has(date) }),
        counts: Object.fromEntries(marks.map(m => [m.id, all.filter(t => t === m.id).length])),
        journals: journals.map(j => {
          const on = addDays(date, j.lag), e = j.entries.get(on);

          return { name: j.name, level: e?.level ?? null, reasons: e?.reasons ?? [], on };
        }),
        courses: running.map(({ course, name, days }) => ({
          id: course.id, name, meds: days.get(date) ?? [],
        })),
      };
    });
  }

  exportRows({ from, to }) {
    const { marks } = this.data;
    const days = Array.from({ length: diffDays(to, from) + 1 }, (_, i) => addDays(from, i));

    return this.week(days).map(row => ({
      date: row.date,
      items: row.items.map(({ kind, name }) => ({ kind, name })),
      marks: marks.map(({ id, name }) => ({ name, count: row.counts[id] })),
      journals: row.journals,
      trained: row.trained ?? null,
      courses: row.courses.map(({ name, meds }) => ({ name, meds })),
      note: row.note,
    }));
  }
}
