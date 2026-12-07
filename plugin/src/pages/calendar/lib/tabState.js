import { monthGrid, weekOf } from "#/shared/lib/dates.js";
// The calendar tab's state: what Obsidian saves with the workspace layout and gives back after a
// restart. `date` null = follow today (the week or month of today, moving on by itself); a date =
// the one picked.

export const DEFAULT = Object.freeze({
  date: null, view: "week", showDone: false, showSkipped: true, showRepeats: true, tab: "tasks",
  taskList: "all", taskStatus: "active", recurrence: "any", taskArea: null, backlogOpen: false,
});

const LISTS = ["all", "nodate", "ahead", "pool"];

// what's saved with the layout; the rest of the tab's state is not
export const SAVED = Object.keys(DEFAULT);

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const pick = (v, ok, fallback) => (ok(v) ? v : fallback);
const bool = v => typeof v === "boolean";

// a saved state as a whole one: unknown or broken fields get their defaults
export function readState(saved) {
  const s = saved && typeof saved === "object" ? saved : {};

  return {
    date: pick(s.date, v => typeof v === "string" && DATE.test(v), null),
    view: pick(s.view, v => v === "week" || v === "month", "week"),
    showDone: pick(s.showDone, bool, false),
    showSkipped: pick(s.showSkipped, bool, DEFAULT.showSkipped),
    tab: s.tab === "projects" ? "projects" : "tasks",
    // TODO: after support for pre-filter workspace layouts ends, remove the old list
    // and regulars tab fallbacks together with their migration test.
    taskList: pick(s.taskList ?? s.tab, v => LISTS.includes(v), "all"),
    taskStatus: pick(s.taskStatus, v => ["active", "paused", "archived"].includes(v), "active"),
    recurrence: pick(s.recurrence, v => ["any", "regular", "once"].includes(v),
      s.tab === "regulars" ? "regular" : "any"),
    taskArea: pick(s.taskArea, v => typeof v === "string" && v.length > 0, null),
    showRepeats: pick(s.showRepeats, bool, DEFAULT.showRepeats),
    backlogOpen: pick(s.backlogOpen, bool, false),
  };
}

// The date shown below the phone grid (picked is local to the open tab).
export function pickedDay(state, { days, today, base, view }) {
  if (days.includes(state.picked)) return state.picked;
  if (view === "week") return days.includes(today) ? today : base;
  return base.slice(0, 7) === today.slice(0, 7) ? today : base.slice(0, 8) + "01";
}

export const baseDate  = (state, today) => state.date ?? today;

export const shownDays = (state, today) =>
  state.view === "month" ? monthGrid(baseDate(state, today)) : weekOf(baseDate(state, today));

// the state's date for a picked one: null (follow today) when it falls in today's week (week view)
// or month
export const dateFor = (date, view, today) => !date || (view === "month"
  ? date.slice(0, 7) === today.slice(0, 7)
  : weekOf(date)[0] === weekOf(today)[0]) ? null : date;

// show `date`'s week or month (null: follow today), from the shown view
export const goTo = (state, date, { view, today }) => { state.date = dateFor(date, view, today); };
