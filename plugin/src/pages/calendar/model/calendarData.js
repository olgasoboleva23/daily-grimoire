// Calendar history and entries for the days and panels drawn by the calendar.
import { t as tr } from "#/shared/i18n/index.js";
import { calendarDate } from "../lib/calendarDate.js";
import { Task, TaskOccurrence } from "#/entities/task/index.js";
import { addDays, diffDays, weekday } from "#/shared/lib/dates.js";

const ORDER = { open: 0, overdue: 0, ghost: 1, done: 2, skipped: 3 };

// What the calendar shows, worked out once per draw from the tasks, the pool's records, the shown
// days, today and the areas' order (keys; unknown areas last):
//   byDay    open, overdue and skipped on their planned date; done on their completion date;
//            projected repeats only on future dates
//   missed   open tasks whose day has passed, most recent first
//   backlog  No date: open one-offs with no date (not a project's: those are in Projects), by
//            area, then task order
//   pool     reusable tasks by area, then
//            the longest since last done (never done first)
//   regulars open 🔁 tasks (an undated one is paused) but dated birthdays (a yearly rule, in Ahead):
//            by area, dated before paused, the longest overdue, then the longest since last done
//   ahead    open tasks with a real date after today's week, by date, then area
//   all      every task and pool item: what a row's key is looked up in
// and the meta lines of the bottom panel's cards.
export class CalendarData {
  static #progress(entries) {
    return {
      planned: entries.filter(e => !e.isParent && e.kind !== "ghost").length,
      done: entries.filter(e => !e.isParent && e.kind === "done").length,
    };
  }

  // Sort independent tasks. Children already follow the occurrence or projected repeat's order.
  static #chain(list) {
    const children = new Map(), roots = [], out = [];
    const byId = new Map(list.filter(entry => entry.kind !== "ghost")
      .map(entry => [entry.t.id, entry]));

    for (const entry of list) {
      const lead = entry.follows ?? byId.get(entry.t.parentId);

      if (!lead) roots.push(entry);
      else {
        if (!children.has(lead)) children.set(lead, []);
        children.get(lead).push(entry);
      }
    }

    function draw(entry, parent, group) {
      if (parent) entry.follows = parent;
      entry.dayGroup = group;
      out.push(entry);
      if (children.has(entry)) {
        entry.children = children.get(entry);
        for (const child of entry.children) draw(child, entry, group);
      }
    }

    roots.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]
      || Task.daytimeRank(a.t.daytime) - Task.daytimeRank(b.t.daytime)
      || a.t.dayPosition - b.t.dayPosition);
    for (const root of roots) draw(root, null, root.t.dayGroup);

    return out;
  }

  static #doneText(h) {
    return tr("planning.calendar.doneHistory", {
      count: h.count, date: calendarDate(h.last, { day: "numeric", month: "short" }),
    });
  }

  /**
   * @param {{
   *   tasks: TaskOccurrence[], catalog: Task[], days: string[], today: string,
   *   areaOrder?: string[],
   *   inProject?: Set<number>, foodIds?: Set<number>, area?: string
   * }} args
   */
  constructor({ tasks: allTasks, catalog, days, today, areaOrder = [],
    inProject = new Set(), foodIds = new Set(), area }) {
    const byTask = new Map(catalog.map(task => [task.id, task]));

    this.today = today;
    this.independentTask = task => !inProject.has(task.id) && !foodIds.has(task.id);
    this.areaOrder = areaOrder;
    this.byDay = Object.fromEntries(days.map(d => [d, []]));
    const sunday = addDays(today, 7 - weekday(today));
    const ahead = new Map(), last = days.at(-1);
    // Children can appear on different days or under a different area filter than their parent.
    const parents = new Set(allTasks.map(t => t.parentId).filter(id => id != null));
    const isParent = t => !!t.task.record.subtasks?.length || parents.has(t.id);
    const variantDates = new Map();
    const countVariant = (t, date, entry = null) => {
      if (!variantDates.has(t.taskId)) variantDates.set(t.taskId, []);
      variantDates.get(t.taskId).push({ date, entry });
    };

    const projectRepeat = (date, t, follows, seen) => {
      const entry = { t, kind: "ghost", follows, isParent: !!t.task.record.subtasks?.length };
      const visible = !area || t.task.area === area;

      if (visible) {
        this.byDay[date]?.push(entry);
        if (t.task.variants.length) countVariant(t, date, this.byDay[date] ? entry : null);
      }

      for (const id of t.task.record.subtasks ?? []) {
        const task = byTask.get(id);

        if (!task || seen.has(id)) continue;
        const child = new TaskOccurrence({ task_id: id, date }, task);
        projectRepeat(date, child, visible ? entry : null, new Set([...seen, id]));
      }
    };

    // A child still appears in its own area on the parent's projected dates.
    for (const t of allTasks) {
      if (!t.isOpen || !t.date) continue;
      if (area && t.task.area !== area && !t.task.record.subtasks?.length) continue;
      if (t.task.variants.length) countVariant(t, t.date);
      if (!t.isRecurring) continue;
      for (const g of t.task.repeatRule.datesBetween(t.date, last)) {
        if (g <= today) continue;
        if (this.byDay[g] || t.task.variants.length || t.task.record.subtasks?.length) {
          const preview = new TaskOccurrence({ task_id: t.taskId, date: g }, t.task);

          projectRepeat(g, preview, null, new Set([t.taskId]));
        }
      }
    }

    // Open occurrences and earlier previews each consume one place if completed as planned.
    for (const dates of variantDates.values()) {
      dates.sort((a, b) => a.date.localeCompare(b.date));
      dates.forEach(({ entry }, offset) => {
        if (!entry) return;
        const { t } = entry;
        t.variantOffset = offset;
      });
    }

    const tasks = area ? allTasks.filter(t => t.task.area === area) : allTasks;

    for (const t of tasks) {
      if (t.isDone) {
        if (t.doneOn) this.byDay[t.doneOn]?.push({ t, kind: "done", isParent: isParent(t) });
        continue;
      }

      const d = t.date;

      if (t.isSkipped && d) this.byDay[d]?.push({ t, kind: "skipped", isParent: isParent(t) });
      if (!t.isOpen) continue;

      if (!d) continue;

      this.byDay[d]?.push({ t, kind: d < today ? "overdue" : "open", isParent: isParent(t) });
      if (d > sunday && this.independentTask(t.task)
        && (!ahead.has(t.taskId) || d < ahead.get(t.taskId).date))
        ahead.set(t.taskId, t);
    }

    this.ahead = [...ahead.values()]
      .sort((a, b) => a.date.localeCompare(b.date) || this.rank(a.task) - this.rank(b.task));

    this.openRoots = {};
    for (const d of days) {
      this.byDay[d] = CalendarData.#chain(this.byDay[d]);
      this.openRoots[d] = new Map(this.byDay[d].filter(e => e.kind === "open" && !e.follows)
        .map(e => [e.t.sourceKey, e.t]));
    }

    this.doneBy = TaskOccurrence.historyOf(tasks.filter(t => t.isDone && t.doneOn));
    this.skipsBy = TaskOccurrence.historyOf(tasks.filter(t => t.isSkipped));
    this.missed = tasks.filter(t => t.isOverdue(today))
      .sort((a, b) => b.date.localeCompare(a.date));

    const cards = area ? catalog.filter(t => t.area === area) : catalog;
    const available = cards.filter(this.independentTask);

    this.all = [...tasks, ...cards];
    this.backlog = available.filter(t => !t.isPool && !t.isRecurring && !t.plan)
      .sort((a, b) => this.rank(a) - this.rank(b));
    this.pool = available.filter(t => t.isPool).sort((a, b) =>
      this.rank(a) - this.rank(b) || this.lastDone(a).localeCompare(this.lastDone(b)));
    this.regulars = this.sortRegulars(available.filter(t => t.isRecurring));
    const others = available.filter(t => !t.isRecurring && !t.isPool);

    this.independent = [...this.regulars, ...others, ...this.pool.filter(t => !t.isRecurring)]
      .sort((a, b) => this.rank(a) - this.rank(b));
  }

  panelLists(filters, archived) {
    const matches = t => this.matchesPanelFilters(t, filters);

    if (filters.taskStatus === "archived") {
      const all = archived.filter(t => this.independentTask(t) && matches(t))
        .sort((a, b) => this.rank(a) - this.rank(b));

      return {
        all, nodate: all.filter(t => !t.isPool), ahead: [], pool: all.filter(t => t.isPool),
      };
    }

    const noDate = filters.taskStatus === "paused" ? this.regulars : this.backlog;

    return {
      all: this.independent.filter(matches),
      nodate: noDate.filter(matches),
      ahead: this.ahead.filter(t => matches(t.task)),
      pool: this.pool.filter(matches),
    };
  }

  matchesPanelFilters(t, { taskStatus, recurrence, taskArea }) {
    return (!taskArea || t.area === taskArea)
      && (recurrence === "any" || t.isRecurring === (recurrence === "regular"))
      && (taskStatus === "archived" ? t.isArchived
        : !t.isArchived && t.isPaused === (taskStatus === "paused"));
  }

  // A parent outside the active area leaves the visible child as an independent row.
  canReorder(day, task) {
    return this.openRoots[day]?.has(task?.sourceKey) ?? false;
  }

  reorderTargets(day, task, daytime = task.dayGroup, everything = this) {
    if (!this.canReorder(day, task)) return [];
    const visible = this.openRoots[day];
    const roots = [...visible.values()];

    if (everything && everything !== this) {
      for (const [key, item] of everything.openRoots[day])
        if (!visible.has(key)) roots.push(item);
      roots.sort((a, b) => a.dayPosition - b.dayPosition || a.record.position - b.record.position);
    }

    return roots.filter(t => t.id !== task.id && t.dayGroup === daytime);
  }

  // the week's balance: for each of `areas` (keys), its tasks on the shown days (open + done; a 🔁
  // task's faded repeats don't count) and how many of them are done
  balance(areas) {
    const entries = Object.values(this.byDay).flat();

    return areas.map(area => ({
      area, ...CalendarData.#progress(entries.filter(e => e.t.task.area === area)),
    }));
  }

  dayProgress(day) { return CalendarData.#progress(this.byDay[day]); }
  dayLoad(day) {
    const es = this.byDay[day].filter(e => !e.isParent);

    return {
      done: es.filter(e => e.kind === "done").length,
      total: es.length,
      stars: es.reduce((s, e) => s + e.t.task.hpStars, 0),
    };
  }

  // Count each hidden occurrence once, with explicit skips first.
  hiddenBy(entry, shown) {
    if (entry.kind === "skipped" && shown.skipped === false) return "skipped";
    if (!shown.repeats && (entry.kind === "ghost" || entry.t.isRecurring ||
      (entry.follows && this.hiddenBy(entry.follows, shown) === "repeats"))) return "repeats";
    if (!shown.done && entry.kind === "done") return "done";
    return null;
  }

  dayParts(d, shown, includeEmpty = false) {
    const parts = { groups: [], repeats: [], done: [], skipped: [] };
    const grouped = Object.fromEntries(Task.daytimes.map(time => [time, []]));

    for (const entry of this.byDay[d]) {
      const hidden = this.hiddenBy(entry, shown);

      if (!hidden) grouped[entry.dayGroup].push(entry);
      else if (!entry.isParent) parts[hidden].push(entry);
    }

    parts.groups = Task.daytimes.filter(time => includeEmpty || grouped[time].length)
      .map(time => ({ time, rows: grouped[time] }));
    return parts;
  }

  // the place of a task's area in the areas' order, unknown areas last
  rank(t) {
    const i = this.areaOrder.indexOf(t.area);

    return i < 0 ? this.areaOrder.length : i;
  }

  lastDone(t) { return this.doneBy.get(t.id)?.last ?? "0000"; }
  sortRegulars(list) {
    const next = t => t.plan?.date, today = this.today;
    const late = t => t.plan?.overdueDays(today) || -1;

    return list.filter(t => !(t.isBirthday && next(t)))
      .sort((a, b) => this.rank(a) - this.rank(b) || !next(a) - !next(b) || late(b) - late(a)
        || this.lastDone(a).localeCompare(this.lastDone(b)));
  }

  backlogMeta(t) {
    const history = this.doneBy.get(t.id);

    return history ? CalendarData.#doneText(history) : "";
  }
  poolMeta(t) {
    const h = this.doneBy.get(t.id);

    return h ? tr("planning.calendar.doneDaysAgo", {
      history: CalendarData.#doneText(h), days: diffDays(this.today, h.last),
    }) : tr("planning.calendar.neverDone");
  }
  regularHistory(t) {
    const h = this.doneBy.get(t.id), s = this.skipsBy.get(t.id);

    const skipped = s && tr("planning.calendar.skippedHistory", { count: s.count });

    return [h ? CalendarData.#doneText(h) : tr("planning.calendar.neverDone"), skipped]
      .filter(Boolean).join(" · ");
  }
}
