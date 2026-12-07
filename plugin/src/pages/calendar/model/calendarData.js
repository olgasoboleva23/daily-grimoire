// Calendar history and entries for the days and panels drawn by the calendar.
import { Task } from "#/entities/task/index.js";
import { addDays, diffDays, dm, weekday } from "#/shared/lib/dates.js";

function progress(entries) {
  return {
    planned: entries.filter(e => e.kind !== "ghost").length,
    done: entries.filter(e => e.kind === "done").length,
  };
}

const ORDER = { open: 0, overdue: 0, ghost: 1, done: 2, skipped: 3 };

const TIMES = ["morning", "evening", "other"];
const slot = t => Task.daytimeRank(t.daytime);

// a task with #after/id/<id> right under the task with #id/<id> when both are in `list` (after its
// earlier followers), with .follows set to it; the rest in their order
const chain = list => {
  const lead = e => e.t.after && list.find(x =>
    x !== e && [e.t.after].flat().includes(x.t.id));
  const out = list.filter(e => !lead(e));

  for (const e of list.filter(lead)) {
    e.follows = lead(e);
    let i = out.indexOf(e.follows);

    while (out[i + 1]?.follows === e.follows) i++;
    out.splice(i + 1, 0, e);
  }

  return out;
};

const doneText = h => `done ${h.count}× · last ${dm(h.last)}`;

// What the calendar shows, worked out once per draw from the tasks, the pool's records, the shown
// days, today and the areas' order (keys; unknown areas last):
//   byDay    open, overdue and skipped on their planned date; done on their completion date;
//            projected repeats only on future dates
//   missed   "Missed?": open tasks whose day has passed, the latest first
//   backlog  No date: open one-offs with no date (not a project's: those are in Projects), by
//            area, then the longest waiting (created) first
//   pool     the pool's records, each { id, pool: true, rec, path } with its Task: by area, then
//            the longest since last done (never done first)
//   regulars open 🔁 tasks (an undated one is paused) but dated birthdays (a yearly rule, in Ahead):
//            by area, dated before paused, the longest overdue, then the longest since last done
//   ahead    open tasks with a real date after today's week, by date, then area
//   all      every task and pool item: what a row's key is looked up in
// and the meta lines of the bottom panel's cards.
export class CalendarData {
  /**
   * @param {{
   *   tasks: any[], poolLines: any[], days: string[], today: string, areaOrder?: string[],
   *   inProject?: Set<string>
   * }} args
   */
  constructor({ tasks, poolLines, days, today, areaOrder = [], inProject = new Set() }) {
    this.today = today;
    this.inProject = inProject;
    this.areaOrder = areaOrder;
    this.byDay = Object.fromEntries(days.map(d => [d, []]));
    const sunday = addDays(today, 7 - weekday(today));
    const backlog = [], ahead = [], last = days.at(-1);
    const outsideProjects = t => !inProject.has(t.id);

    for (const t of tasks) {
      if (t.isDone) {
        if (t.doneOn) this.byDay[t.doneOn]?.push({ t, kind: "done" });
        continue;
      }

      const d = t.date;

      if (t.isSkipped && d) this.byDay[d]?.push({ t, kind: "skipped" });
      if (!t.isOpen) continue;

      if (!d) { if (!t.isRecurring && outsideProjects(t)) backlog.push(t); continue; }

      this.byDay[d]?.push({ t, kind: d < today ? "overdue" : "open" });
      if (d > sunday && outsideProjects(t)) ahead.push(t);
      for (const g of t.repeatRule?.datesBetween(d, last) ?? [])
        if (g > today) this.byDay[g]?.push({ t, kind: "ghost" });
    }

    this.ahead = ahead.sort((a, b) => a.date.localeCompare(b.date) || this.rank(a) - this.rank(b));

    for (const d of days) {
      const entries = this.byDay[d].sort((a, b) => ORDER[a.kind] - ORDER[b.kind]
        || slot(a.t) - slot(b.t)
        || (a.t.rec?.order ?? Infinity) - (b.t.rec?.order ?? Infinity)
        || 0);

      this.byDay[d] = chain(entries);
    }

    this.doneBy = Task.historyOf(tasks.filter(t => t.isDone && t.doneOn));
    this.skipsBy = Task.historyOf(tasks.filter(t => t.isSkipped));
    this.missed = tasks.filter(t => t.isOverdue(today))
      .sort((a, b) => b.date.localeCompare(a.date));

    this.all = [...tasks, ...poolLines];
    this.backlog = backlog.sort((a, b) =>
      this.rank(a) - this.rank(b)
      || (a.created ?? "9").localeCompare(b.created ?? "9"));
    this.pool = poolLines.filter(outsideProjects).sort((a, b) =>
      this.rank(a) - this.rank(b) || this.lastDone(a).localeCompare(this.lastDone(b)));
    const regulars = tasks.filter(t => t.isOpen && t.isRecurring && outsideProjects(t));

    this.regulars = this.sortRegulars(regulars);
    const regularSet = new Set(this.regulars);
    const others = tasks.filter(t => t.isOpen && outsideProjects(t) && !regularSet.has(t));

    this.independent = [...this.regulars, ...others, ...this.pool]
      .sort((a, b) => this.rank(a) - this.rank(b));
  }

  panelLists(filters, archived) {
    const matches = t => this.matchesPanelFilters(t, filters);

    if (filters.taskStatus === "archived") {
      const all = archived.filter(t => !this.inProject.has(t.id) && matches(t))
        .sort((a, b) => this.rank(a) - this.rank(b));

      return {
        all, nodate: all.filter(t => !t.rec.pool), ahead: [], pool: all.filter(t => t.rec.pool),
      };
    }

    const noDate = filters.taskStatus === "paused" ? this.regulars : this.backlog;

    return {
      all: this.independent.filter(matches),
      nodate: noDate.filter(matches),
      ahead: this.ahead.filter(matches),
      pool: this.pool.filter(matches),
    };
  }

  matchesPanelFilters(t, { taskStatus, recurrence, taskArea }) {
    return (!taskArea || t.area === taskArea)
      && (recurrence === "any" || t.isRecurring === (recurrence === "regular"))
      && (taskStatus === "archived" ? t.isArchived
        : !t.isArchived && (t.isPool || t.isOpen) && t.isPaused === (taskStatus === "paused"));
  }

  // Both drop highlighting and the saved order use the roots of this day's displayed chains.
  reorderTargets(day, task) {
    const roots = this.byDay[day].filter(e => e.kind === "open" && !e.follows);

    if (!roots.some(e => e.t.sourceKey === task.sourceKey)) return [];
    return roots.map(e => e.t).filter(other => task.canReorder(other));
  }

  // the week's balance: for each of `areas` (keys), its tasks on the shown days (open + done; a 🔁
  // task's faded repeats don't count) and how many of them are done
  balance(areas) {
    const entries = Object.values(this.byDay).flat();

    return areas.map(area => ({ area, ...progress(entries.filter(e => e.t.area === area)) }));
  }

  dayProgress(day) { return progress(this.byDay[day]); }
  dayLoad(day) {
    const es = this.byDay[day];

    return {
      done: es.filter(e => e.kind === "done").length,
      total: es.length,
      stars: es.reduce((s, e) => s + e.t.hpStars, 0),
    };
  }

  // Count each hidden occurrence once, with explicit skips first.
  hiddenBy(entry, shown) {
    if (entry.kind === "skipped" && shown.skipped === false) return "skipped";
    if (!shown.repeats && entry.t.isRecurring) return "repeats";
    if (!shown.done && entry.kind === "done") return "done";
    return null;
  }

  dayParts(d, shown) {
    const parts = { groups: [], repeats: [], done: [], skipped: [] };
    const grouped = { morning: [], evening: [], other: [] };

    for (const entry of this.byDay[d]) {
      const hidden = this.hiddenBy(entry, shown);

      if (hidden) parts[hidden].push(entry);
      else grouped[(entry.follows ?? entry).t.dayGroup].push(entry);
    }

    parts.groups = TIMES.filter(time => grouped[time].length)
      .map(time => ({ time, rows: grouped[time] }));
    return parts;
  }

  // the place of a task's area in the areas' order, unknown areas last
  rank(t) {
    const i = this.areaOrder.indexOf(t.area);

    return i < 0 ? this.areaOrder.length : i;
  }

  lastDone(t) { return this.doneBy.get(t.key)?.last ?? "0000"; }
  sortRegulars(list) {
    const next = t => t.date, today = this.today;
    const late = t => next(t) && next(t) < today ? diffDays(today, next(t)) : -1;

    return list.filter(t => !(t.isBirthday && next(t)))
      .sort((a, b) => this.rank(a) - this.rank(b) || !next(a) - !next(b) || late(b) - late(a)
        || this.lastDone(a).localeCompare(this.lastDone(b)));
  }

  backlogMeta(t) {
    const created = t.created, h = this.doneBy.get(t.key);

    return [created && `waiting ${diffDays(this.today, created)} d`, h && doneText(h)]
      .filter(Boolean).join("  ·  ");
  }
  poolMeta(t) {
    const h = this.doneBy.get(t.key);

    return h ? `${doneText(h)} · ${diffDays(this.today, h.last)} d ago` : "never done";
  }
  regularHistory(t) {
    const h = this.doneBy.get(t.key), s = this.skipsBy.get(t.key);

    return [h ? doneText(h) : "never done", s && `skipped ${s.count}×`].filter(Boolean).join(" · ");
  }
}
