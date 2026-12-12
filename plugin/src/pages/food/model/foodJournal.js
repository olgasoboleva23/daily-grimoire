// Menu choices and weekly rows from the food journal and catalog.
import { addDays, diffDays } from "#/shared/lib/dates.js";
import { t } from "#/shared/i18n/index.js";
import { byName } from "#/shared/lib/find.js";
import { inRanges } from "#/shared/lib/ranges.js";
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

      const running = courses.filter(({ course }) => course.isRunning(date));

      return {
        date, dayId: day.id, items, note: day.note, ...(task && { trained: task.days.has(date) }),
        counts: Object.fromEntries(marks.map(m => [m.id, all.filter(t => t === m.id).length])),
        journals: journals.map(j => {
          const on = addDays(date, j.lag), e = j.entries.get(on);

          return { name: j.name, level: e?.level ?? null, reasons: e?.reasons ?? [], on };
        }),
        // a course on that day, its medicines still on then (each its own days)
        courses: running.map(({ course, name, meds, taken }) => {
          const courseDay = diffDays(date, course.start) + 1;

          return {
            id: course.id, name,
            meds: meds.filter(m => inRanges(m.ranges, courseDay))
              .map(m => ({ code: m.code, name: m.name, taken: !!taken.get(date)?.has(m.code) })),
          };
        }),
      };
    });
  }
}
