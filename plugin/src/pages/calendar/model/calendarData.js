// Calendar history and entries for the days and panels drawn by the calendar.
import { t as tr } from "#/shared/i18n/index.js";
import { calendarDate } from "../lib/calendarDate.js";
import { Task } from "#/entities/task/index.js";
import { addDays, diffDays, weekday } from "#/shared/lib/dates.js";

function progress(entries) {
  return {
    planned: entries.filter(e => !e.isParent && e.kind !== "ghost").length,
    done: entries.filter(e => !e.isParent && e.kind === "done").length,
  };
}

const ORDER = { open: 0, overdue: 0, ghost: 1, done: 2, skipped: 3 };

const TIMES = ["morning", "evening", "other"];
const slot = t => Task.daytimeRank(t.daytime);

// Sort independent tasks. Children already follow the occurrence or projected repeat's order.
function chain(list) {
  const children = new Map(), roots = [], out = [];
  const byPath = new Map();

  for (const entry of list) {
    if (entry.kind === "ghost") continue;
    const { path, line } = entry.t.src;

    if (!byPath.has(path)) byPath.set(path, new Map());
    byPath.get(path).set(line, entry);
  }

  for (const entry of list) {
    const src = entry.t.src;
    const lead = entry.follows ?? (src.parent != null && byPath.get(src.path)?.get(src.parent));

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
    || slot(a.t) - slot(b.t)
    || (a.t.rec?.position ?? Infinity) - (b.t.rec?.position ?? Infinity)
    || 0);
  for (const root of roots) draw(root, null, root.t.dayGroup);

  return out;
}

const doneText = h => tr("planning.calendar.doneHistory", {
  count: h.count, date: calendarDate(h.last, { day: "numeric", month: "short" }),
});

// What the calendar shows, worked out once per draw from the tasks, the pool's records, the shown
// days, today and the areas' order (keys; unknown areas last):
//   byDay    open, overdue and skipped on their planned date; done on their completion date;
//            projected repeats only on future dates
//   missed   open tasks whose day has passed, most recent first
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
   *   inProject?: Set<string>, records?: Map<string, any>, area?: string
   * }} args
   */
  constructor({ tasks: allTasks, poolLines, days, today, areaOrder = [], inProject = new Set(),
    records = new Map(), area }) {
    this.today = today;
    this.inProject = inProject;
    this.areaOrder = areaOrder;
    this.byDay = Object.fromEntries(days.map(d => [d, []]));
    const sunday = addDays(today, 7 - weekday(today));
    const backlog = [], ahead = [], last = days.at(-1);
    const outsideProjects = t => !inProject.has(t.id);
    // Children can appear on different days or under a different area filter than their parent.
    const parentLines = new Set(allTasks.filter(t => t.src.parent != null)
      .map(t => `${t.src.path}\n${t.src.parent}`));
    const isParent = t => !!t.rec?.subtasks?.length
      || parentLines.has(`${t.src.path}\n${t.src.line}`);
    const variantDates = new Map();
    const countVariant = (t, date, entry = null) => {
      if (!variantDates.has(t.id)) variantDates.set(t.id, []);
      variantDates.get(t.id).push({ date, entry });
    };

    const projectRepeat = (date, t, follows, seen) => {
      const entry = { t, kind: "ghost", follows, isParent: !!t.rec?.subtasks?.length };
      const visible = !area || t.area === area;

      if (visible) {
        this.byDay[date]?.push(entry);
        if (t.variants.length) countVariant(t, date, this.byDay[date] ? entry : null);
      }

      for (const id of t.rec?.subtasks ?? []) {
        const rec = records.get(id);

        if (!rec || rec.archived || seen.has(id)) continue;
        const child = new Task(`- [ ] ${id}`, { ...t.src, id }, rec);
        projectRepeat(date, child, visible ? entry : null, new Set([...seen, id]));
      }
    };

    // A child still appears in its own area on the parent's projected dates.
    for (const t of allTasks) {
      if (!t.isOpen || !t.date || (area && t.area !== area && !t.rec?.subtasks?.length)) continue;
      if (t.variants.length) countVariant(t, t.date);
      for (const g of t.repeatRule?.datesBetween(t.date, last) ?? [])
        if (g > today && (this.byDay[g] || t.variants.length || t.rec?.subtasks?.length))
          projectRepeat(g, t, null, new Set([t.id]));
    }

    // Open occurrences and earlier previews each consume one place if completed as planned.
    for (const dates of variantDates.values()) {
      dates.sort((a, b) => a.date.localeCompare(b.date));
      dates.forEach(({ entry }, offset) => {
        if (!entry) return;
        const { t } = entry;
        entry.t = new Task(t.line, t.src, t.rec);
        entry.t.variantOffset = offset;
      });
    }

    const tasks = area ? allTasks.filter(t => t.area === area) : allTasks;

    if (area) poolLines = poolLines.filter(t => t.area === area);
    for (const t of tasks) {
      if (t.isDone) {
        if (t.doneOn) this.byDay[t.doneOn]?.push({ t, kind: "done", isParent: isParent(t) });
        continue;
      }

      const d = t.date;

      if (t.isSkipped && d) this.byDay[d]?.push({ t, kind: "skipped", isParent: isParent(t) });
      if (!t.isOpen) continue;

      if (!d) { if (!t.isRecurring && outsideProjects(t)) backlog.push(t); continue; }

      this.byDay[d]?.push({ t, kind: d < today ? "overdue" : "open", isParent: isParent(t) });
      if (d > sunday && outsideProjects(t)) ahead.push(t);
    }

    this.ahead = ahead.sort((a, b) => a.date.localeCompare(b.date) || this.rank(a) - this.rank(b));

    for (const d of days) this.byDay[d] = chain(this.byDay[d]);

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
    const es = this.byDay[day].filter(e => !e.isParent);

    return {
      done: es.filter(e => e.kind === "done").length,
      total: es.length,
      stars: es.reduce((s, e) => s + e.t.hpStars, 0),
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

  dayParts(d, shown) {
    const parts = { groups: [], repeats: [], done: [], skipped: [] };
    const grouped = { morning: [], evening: [], other: [] };

    for (const entry of this.byDay[d]) {
      const hidden = this.hiddenBy(entry, shown);

      if (!hidden) grouped[entry.dayGroup].push(entry);
      else if (!entry.isParent) parts[hidden].push(entry);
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

    const waiting = created && tr("planning.calendar.waitingSince", {
      days: diffDays(this.today, created),
    });

    return [waiting, h && doneText(h)]
      .filter(Boolean).join("  ·  ");
  }
  poolMeta(t) {
    const h = this.doneBy.get(t.key);

    return h ? tr("planning.calendar.doneDaysAgo", {
      history: doneText(h), days: diffDays(this.today, h.last),
    }) : tr("planning.calendar.neverDone");
  }
  regularHistory(t) {
    const h = this.doneBy.get(t.key), s = this.skipsBy.get(t.key);

    const skipped = s && tr("planning.calendar.skippedHistory", { count: s.count });

    return [h ? doneText(h) : tr("planning.calendar.neverDone"), skipped]
      .filter(Boolean).join(" · ");
  }
}
