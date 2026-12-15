import { t as translate } from "#/shared/i18n/index.js";

// Scheduled reminders and the morning task count for one day.
export class DailyNotificationSchedule {
  constructor(tasks, today, goals) {
    this.tasks = tasks;
    this.today = today;
    this.goals = goals;
  }

  get due() { return this.tasks.filter(t => t.isOpen && t.date === this.today); }

  get dayCounts() {
    const overdue = this.tasks.filter(t => t.isOverdue(this.today)).length;

    return { due: this.due.length, overdue };
  }

  get reminders() {
    const out = [];

    for (const t of this.due) {
      const goal = t.task.goal && this.goals.find(g => g.key === t.task.goal);

      if (goal) {
        out.push({ at: goal.remind, title: goal.name, body: goal.plan || goal.min || goal.name });
        continue;
      }

      const m = t.text.match(/(?:^|\s)(\d{1,2}):(\d{2})(?!\d)/);

      if (!m) continue;
      const mins = Math.max(0, Number(m[1]) * 60 + Number(m[2]) - 30);
      const two = n => String(n).padStart(2, "0");
      const at = `${two(Math.floor(mins / 60))}:${two(mins % 60)}`;
      out.push({ at, title: translate("app.notify.soon"),
        body: t.text.replace(/#[^\s]+/g, "").trim() });
    }

    return out.sort((a, b) => a.at.localeCompare(b.at));
  }
}
