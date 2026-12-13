// Calendar panel projects, task limits and recurrence labels.
import { t as tr } from "#/shared/i18n/index.js";
import { Project, Stage } from "#/entities/project/index.js";

const weekdays = new Set(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

export const SHOWN = 8;   // No date: the first 8 until "show all"

export function panelProjects(projects, tasks) {
  const index = Stage.index(tasks);

  // A stage can own a Pool or archive record even when it has no open Master line.
  for (const t of tasks)
    if (!index.has(t.id) && (t.isPool || t.isArchived))
      index.set(t.id, { id: t.id, t, done: false });

  return [...projects].filter(([, p]) => new Project(p).inCalendar).map(([key, p]) => {
    const stages = (p.stages ?? [])
      .map(s => ({ name: s.name, entries: new Stage(s).entries(index).filter(e => !e.done) }))
      .filter(s => s.entries.length);

    return { key, title: p.name, stages, open: stages.reduce((n, s) => n + s.entries.length, 0) };
  }).filter(p => p.stages.length);
}

// A 🔁 rule in short words: "every 3 days when done" → "every 3 days after done", weekdays → "Mon ·
// Wed · Fri" (+ " after done" for "when done"); an unknown rule comes back as written.
export const ruleText = rule => {
  const r = rule.trim(), base = r.replace(/\s*when done$/, ""), after = base !== r;
  const weekly = base.match(/^every week on (.+)$/);
  const interval = base.match(/^every (\d+) (day|week|month|year)s?$/);
  const unit = base.match(/^every (day|week|month|year)$/);
  const monthly = base.match(/^every month on the (\w+)$/);
  let text = base;

  if (weekly) text = weekly[1].split(/,\s*|\s+and\s+/).map(day => {
    const key = day.slice(0, 3).toLowerCase();

    return weekdays.has(key) ? tr(`planning.calendar.repeat.weekday.${key}`) : day.slice(0, 3);
  }).join(" · ");
  else if (interval) {
    const count = Number(interval[1]);
    text = tr(`planning.calendar.repeat.interval.${interval[2]}`, { count }, count);
  }
  else if (unit) text = tr(`planning.calendar.repeat.single.${unit[1]}`);
  else if (monthly) text = tr("planning.calendar.repeat.monthlyOn", { day: monthly[1] });

  return after ? tr("planning.calendar.repeat.afterDone", { rule: text }) : text;
};

// A calendar view caches presentation within one draw and adds its own available actions.
export function calendarTaskInfo(t, ctx, app) {
  if (!ctx.infos.has(t)) {
    const canSkip = ctx.actions.canSkip(t);

    const steps = (t.rec?.steps ?? []).map(({ id, name, sticker }) =>
      ({ id, text: name, label: name, sticker: t.stickerUrl(sticker, app) }));

    ctx.infos.set(t, { ...t.info(ctx.settingsStore, app), steps,
      canArchive: !!t.id && !!t.rec && !t.isArchived && (t.isOpen || t.isPool),
      archived: t.isArchived,
      canSkip, canPause: t.isOpen && t.isRecurring && !!t.date, canUnplan: !!t.date && !canSkip });
  }

  return ctx.infos.get(t);
}
