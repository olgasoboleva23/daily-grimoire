// Menu choices and weekly rows from the food journal and catalog.
import { addDays, diffDays } from "#/shared/lib/dates.js";
import { byName } from "#/shared/lib/find.js";
import { inRanges } from "#/shared/lib/ranges.js";
import { Dish } from "#/entities/dish/index.js";
import { FoodDay } from "#/entities/food-log/index.js";

export class FoodJournal {
  constructor(data) { this.data = data; }

  menu(includeDeleted = false) {
    const data = this.data;
    const icons = new Map(data.marks.map(m => [m.tag, m.icon]));
    const items = includeDeleted ? data.items : data.items.filter(i => !i.deleted);
    const dishes = includeDeleted ? data.dishes : data.dishes.filter(d => !d.record.deleted);
    const entries = [...items, ...Dish.list({ items, dishes })];

    return new Map(entries.map(f => [f.id, {
      id: f.id, kind: f.ingredients ? "dish" : "item",
      name: f.deleted ? `${f.name} (deleted)` : f.name,
      ingredients: f.ingredients?.map(Dish.ingredientText) ?? [],
      marks: f.marks,
      icons: f.marks.map(tag => icons.get(tag) ?? "").join(""),
    }]));
  }

  get choices() {
    const { log, today } = this.data;
    const counts = new Map(), last = new Map(), since = addDays(today, -6);

    for (const [day, entry] of Object.entries(log)) {
      for (const id of new Set(entry.eaten)) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
        if (day >= since && day <= today && day > (last.get(id) ?? "")) last.set(id, day);
      }
    }

    return [...this.menu().values()].sort((a, b) =>
      (last.get(b.id) ?? "").localeCompare(last.get(a.id) ?? "")
        || (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || byName(a, b))
      .map(({ id, kind, name, ingredients, icons }) =>
        ({ id, kind, name, ingredients, icons, recent: last.has(id) }));
  }

  week(days) {
    const { marks, log, journals, courses, task } = this.data;
    const byId = this.menu(true);

    return days.map(date => {
      const day = new FoodDay(log[date], date);
      const foods = day.eaten.map(id => byId.get(id) ?? {
        id, kind: id.startsWith("d") ? "dish" : "item", name: id, marks: [], icons: "",
      });
      const all = foods.flatMap(f => f.marks);
      const items = foods.map(({ id, kind, name, icons }) => ({ id, kind, name, icons }));

      const running = courses.filter(({ course }) => course.isRunning(date));

      return {
        date, items, note: day.note, ...(task && { trained: task.days.has(date) }),
        counts: Object.fromEntries(marks.map(m => [m.tag, all.filter(t => t === m.tag).length])),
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
