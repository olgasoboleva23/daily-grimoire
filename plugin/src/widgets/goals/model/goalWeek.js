// One goal's progress during the selected week and its completion history.
import { t } from "#/shared/i18n/index.js";
import { dm, weekday, weekOf } from "#/shared/lib/dates.js";

export class GoalWeek {
  static datesByGoal(tasks) {
    const dates = new Map();

    for (const item of tasks) {
      if (!item.isDone || !item.doneOn || !item.task.goal) continue;
      if (!dates.has(item.task.goal)) dates.set(item.task.goal, []);
      dates.get(item.task.goal).push(item.doneOn);
    }

    return dates;
  }

  constructor(goal, dates, selected, today) {
    this.goal = goal;
    const week = weekOf(selected), done = new Set(dates);
    const count = week.filter(day => done.has(day)).length;
    const last = dates.reduce((latest, day) => day > latest ? day : latest, "");

    this.count = t("widgets.goals.weekTarget", { count, target: goal.weeklyTarget });
    this.dots = week.map(day => ({
      day, status: this.statusOn(day, done, today), sel: day === selected,
    }));
    const minimum = goal.min && t("widgets.goals.minHint", { min: goal.min });
    const history = dates.length
      && t("widgets.goals.lastDone", { count: dates.length, date: dm(last) });

    this.min = [minimum, history].filter(Boolean).join("  ·  ");
  }

  statusOn(day, done, today) {
    if (done.has(day)) return "done";
    if (this.goal.days?.includes(weekday(day))) return day < today ? "missed" : "planned";
    return "none";
  }
}
