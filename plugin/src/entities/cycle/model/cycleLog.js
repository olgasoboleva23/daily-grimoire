// Calculations over the recorded starts and ends in the cycle journal.
import { addDays, diffDays } from "#/shared/lib/dates.js";

export class CycleLog {
  #periods;

  /** @param {import("../contract/cycle.generated.js").CycleBoundary[]} log */
  constructor(log) {
    const starts = [], ends = [];

    for (const { kind, date } of log) (kind === "start" ? starts : ends).push(date);
    starts.sort();
    ends.sort();
    let endIndex = 0;

    this.#periods = starts.map((start, index) => {
      while (endIndex < ends.length && ends[endIndex] < start) endIndex++;
      const next = starts[index + 1];
      const firstEnd = ends[endIndex];
      const end = next && firstEnd >= next ? undefined : firstEnd;

      return { start, end, next };
    });
  }

  periodAt(date) {
    return this.#periods.filter(p => p.start <= date).at(-1);
  }

  #status(date) {
    const period = this.periodAt(date);

    if (!period) return null;
    const { start, end } = period;

    return {
      start, isPeriod: end ? date <= end : start === this.#periods.at(-1).start,
      ended: !!end && end <= date,
    };
  }

  periodDays(days) {
    return days.map(day => this.#status(day)?.isPeriod ?? false);
  }

  on(date, period = 8) {
    const status = this.#status(date);

    if (!status) return null;
    const { start, isPeriod, ended } = status;
    const past = this.#periods.filter(p => p.start <= date);
    const recent = past.slice(-7);
    const length = recent.length < 2 ? 30
      : Math.round(diffDays(start, recent[0].start) / (recent.length - 1));
    const finished = past.slice(0, -1).filter(p => p.end).slice(-6);
    const totalDays = finished.reduce((sum, p) => sum + diffDays(p.end, p.start) + 1, 0);
    const nextStart = addDays(start, length);

    return {
      day: diffDays(date, start) + 1, length,
      period: finished.length ? Math.round(totalDays / finished.length) : period,
      nextStart, daysUntil: diffDays(nextStart, date),
      isPeriod, ended,
    };
  }

  last(count) {
    return this.#periods.slice(0, -1).slice(-count).map(({ start, end, next }) => ({
      start, length: diffDays(next, start), period: end ? diffDays(end, start) + 1 : null,
    }));
  }

  recent(count, today) {
    const current = this.#periods.filter(p => p.start <= today).at(-1);

    if (!current) return [];
    const { start, end } = current;
    const done = this.last(count - 1).reverse().map(c => ({
      start: c.start, end: addDays(c.start, c.length - 1), days: c.length,
      period: c.period, ovulation: c.length - 14, current: false,
    }));

    return [{
      start, end: today, days: diffDays(today, start) + 1,
      period: end && end <= today ? diffDays(end, start) + 1 : null, ovulation: null, current: true,
    }, ...done];
  }
}

// Keep each boundary between its original neighbours. A period may start and end on one day.
export function cycleDateLimits(log, boundary, today) {
  const { kind, date, start, day } = boundary;

  if (!date) {
    const period = new CycleLog(log).periodAt(day);

    if (kind !== "end" || !period || period.start !== start || period.end) return null;
    if (!log.some(e => e.kind === "start" && e.date === start && e.id === boundary.startId))
      return null;
    return { min: start, max: day < today ? day : today };
  }

  const ordered = [...log].sort((a, b) =>
    a.date.localeCompare(b.date) || b.kind.localeCompare(a.kind));
  const matches = ordered.filter(entry => entry.kind === kind && entry.date === date);

  if (matches.length !== 1 || matches[0].id !== boundary.id) return null;
  const index = ordered.indexOf(matches[0]);
  const prev = ordered[index - 1], next = ordered[index + 1];
  const min = prev && addDays(prev.date, prev.kind === "start" && kind === "end" ? 0 : 1);
  const until = next && addDays(next.date, kind === "start" && next.kind === "end" ? 0 : -1);

  return { min, max: until && until < today ? until : today };
}
