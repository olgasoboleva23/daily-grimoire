// The cycle: its day on a date, the next start forecast, whether it's a period day (tested by
// tests/entities.test.mjs).
import { addDays, diffDays } from "#/shared/lib/dates.js";
import { Mana } from "./mana.js";

// The cycle log: the start dates, the recorded last days of a period (ends) and the usual
// period length. on(date): the day of the cycle, its usual length, the next start and how far, a
// period day or not, ended or not (null before the first start). The end of a cycle is the first
// end between its start and the next start (its last day of the period). Nothing is guessed:
// without an end the latest cycle's period goes on until one is marked, and a past cycle's days
// aren't counted as the period. `period` (the usual length: the average of the last 6 recorded, or
// `period` days if none) is for showing only.
export class CycleLog {
  constructor({ starts, ends = [], period = 8 }) {
    this.starts = starts;
    this.ends = ends;
    this.period = period;
  }

  static fromRecords(records, period = 8) {
    const starts = [], ends = [];

    for (const { kind, date } of records) {
      (kind === "start" ? starts : ends).push(date);
    }

    return new CycleLog({ starts, ends, period });
  }

  on(date) {
    const { starts, ends, period } = this;
  const all  = [...starts].sort();
  const past = all.filter(s => s <= date);

  if (!past.length) return null;
  // a start's end: the first one before the next start
  const endOf = (s, i) =>
    ends.filter(e => e >= s && (all[i + 1] === undefined || e < all[i + 1])).sort()[0];
  const recent = past.slice(-7);
  const gaps = recent.slice(1).map((s, i) => diffDays(s, recent[i]));
  const length = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : 30;
  const lens = all.map((s, i) => [s, endOf(s, i)]).filter(([s, e]) => e && s < past.at(-1))
    .slice(-6).map(([s, e]) => diffDays(e, s) + 1);
  const usual = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : period;
  const last = past.at(-1);
  const end  = endOf(last, all.indexOf(last));
  const day  = diffDays(date, last) + 1;
  const nextStart = addDays(last, length);

  return {
    day, length, period: usual, nextStart, daysUntil: diffDays(nextStart, date),
    // no end: ongoing only in the latest cycle
    isPeriod: end ? date <= end : all.at(-1) === last,
    ended: !!end && end <= date,
  };
  }

  // the end to mark when the period is over on `today`: yesterday was its last day (not before
  // the start)
  endFor(today) {
    const last = [...this.starts].filter(s => s <= today).sort().at(-1);
    const yesterday = addDays(today, -1);

    return last && yesterday < last ? last : yesterday;
  }

  // the last n finished cycles, oldest first:
  // { start, length (days to the next start), period (days, null without an end) }
  last(n) {
    const all = [...this.starts].sort();

    return all.slice(0, -1).map((start, i) => {
      const end = this.ends.filter(e => e >= start && e < all[i + 1]).sort()[0];

      return {
        start,
        length: diffDays(all[i + 1], start),
        period: end ? diffDays(end, start) + 1 : null,
      };
    }).slice(-n);
  }
  // the current cycle up to `today`, then the finished ones, newest first, n in all: { start, end
  // (its last day), days, period (days, null without an end), ovulation (the day of the cycle, 14
  // days before its end; null for the current one), current }
  recent(n, today) {
    const all = [...this.starts].filter(s => s <= today).sort();

    if (!all.length) return [];
    const last = all.at(-1), end = this.ends.filter(e => e >= last && e <= today).sort()[0];
    const current = {
      start: last, end: today, days: diffDays(today, last) + 1,
      period: end ? diffDays(end, last) + 1 : null, ovulation: null, current: true,
    };
    const done = this.last(n - 1).reverse().map(c => ({
      start: c.start, end: addDays(c.start, c.length - 1), days: c.length,
      period: c.period, ovulation: c.length - 14, current: false,
    }));

    return [current, ...done];
  }

  // Phases for a cycle of `length` days and a period of `period` days, with bounds,
  // value, phase }: ovulation 14 days before the next start, the 5 days before it and the day after
  // count with it; a phase a short cycle leaves no days for is dropped
  static mpPhases(length, period) {
    const ov = length - 14, phases = [];
    let from = 1;
    const bounds = [
      [period, 1, "period"],
      [ov - 6, 3, "follicular"],
      [ov + 1, 4, "ovulation"],
      [length - 5, 3, "luteal"],
      [length, 2, "pre-period"],
    ];

    for (const [to, value, phase] of bounds) {
      if (to >= from) phases.push({ from, to, value, phase });
      from = Math.max(from, to + 1);
    }

    return phases;
  }

  // MP on a day: `cycle` is CycleLog.on(day) ({ day, length, period, isPeriod }), null without
  // a cycle log. The logged period wins; beyond the usual cycle length it stays before
  // the period. up: the next rise this cycle ({ value, in: days }), null at the top
  static mana(cycle) {
    if (!cycle) return null;
    const { day, length, period, isPeriod } = cycle, phases = CycleLog.mpPhases(length, period);
    let i = phases.findIndex(p => day <= p.to);

    if (i < 0) i = phases.length - 1;
    let now = phases[i];

    if (isPeriod) now = phases[0];
    else if (now.phase === "period") now = phases[1] ?? now;
    const next = phases.slice(i + 1).find(p => p.value > now.value);
    const up = next ? { value: next.value, in: next.from - day } : null;

    return new Mana(now, day, up, phases);
  }
}
