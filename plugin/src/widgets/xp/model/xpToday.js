// Daily XP, its seven-day trend and the selected month's heatmap.
import { useSettingsStore } from "#/shared/config/index.js";
import { addDays, addMonths, diffDays } from "#/shared/lib/dates.js";
import { xpLegend } from "../lib/xp.js";

const settingsStore = useSettingsStore();

export class XpToday {
  constructor(tasks, day) {
    const { levels } = settingsStore;
    const start = day.slice(0, 8) + "01", nextMonth = addMonths(start, 1);
    const levelOf = xp => levels.find(l => xp <= l.max) ?? levels.at(-1);
    // task XP by completion day
    const xpByDay = new Map();

    for (const t of tasks.filter(t => t.isDone && t.doneOn))
      xpByDay.set(t.doneOn, (xpByDay.get(t.doneOn) ?? 0) + t.task.xp);

    const days = Array.from({ length: diffDays(nextMonth, start) }, (_, i) => addDays(start, i));
    // the 7 days ending on the selected day (not the month's first week: its future days would
    // pull it down)
    const last7 = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6));
    const avg = Math.round(last7.reduce((a, d) => a + (xpByDay.get(d) ?? 0), 0) / 7);
    const todayXP = xpByDay.get(day) ?? 0;

    this.todayXP = todayXP;
    this.aura = levelOf(todayXP).name;
    this.trend = todayXP > avg ? "↑" : "↓";
    this.vals = days.map(d => levels.indexOf(levelOf(xpByDay.get(d) ?? 0)));
    this.legend = xpLegend(levels);
  }
}
