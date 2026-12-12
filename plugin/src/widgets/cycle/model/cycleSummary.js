// Cycle day, forecast and recent periods shown in the dashboard card.
import { CycleLog, Mana } from "#/entities/cycle/index.js";
import { dm } from "#/shared/lib/dates.js";
import { chart, pill } from "../lib/cycleChart.js";

export class CycleSummary {
  constructor(log, day, period) {
    this.log = log;
    this.day = day;
    this.journal = new CycleLog(log);
    this.cycle = this.journal.on(day, period);
  }

  get mark() {
    if (this.cycle?.isPeriod && !this.cycle.ended) {
      const { start, end } = this.journal.periodAt(this.day);

      if (!end) {
        const startId = this.log.find(e => e.kind === "start" && e.date === start)?.id;

        return { kind: "end", start, startId, day: this.day, text: "Завершить месячные" };
      }

      const entry = this.log.find(e => e.kind === "end" && e.date === end);

      return { ...entry, text: "Изменить окончание" };
    }

    return { kind: "start", text: "started today" };
  }

  get history() {
    return this.log.map(entry => ({ ...entry, value: entry.kind === "start" ? "Start" : "End" }));
  }

  get head() {
    const cycle = this.cycle;

    if (!cycle) return null;
    const mana = Mana.fromCycle(cycle);

    return {
      day: cycle.day, period: cycle.isPeriod, phase: mana.phase,
      title: `${mana.line}\n\n${mana.table}`,
      next: dm(cycle.nextStart),
      when: cycle.daysUntil >= 0 ? `in ${cycle.daysUntil} d` : `${-cycle.daysUntil} d late`,
    };
  }

  get rows() {
    return this.journal.recent(4, this.day).map(cycle => {
      // Until its end is marked, the current period spans the days recorded so far.
      const c = cycle.current && cycle.period === null && this.cycle?.isPeriod
        ? { ...cycle, period: cycle.days } : cycle;

      return {
        start: c.start,
        when: `${dm(c.start)} – ${c.current ? "now" : dm(c.end)}`,
        length: `${c.period ? `${c.period} d period · ` : ""}${c.days} d`
          + (c.current ? " so far" : ""),
        pills: Array.from({ length: c.days }, (_, i) => pill(c, i + 1)),
      };
    });
  }

  get charts() {
    const stats = this.journal.last(10);
    const lengths = stats.map(c => c.length);
    const periods = stats.filter(c => c.period).map(c => c.period);

    return [
      lengths.length && { title: "cycle", kind: "len", ...chart(lengths) },
      periods.length && { title: "period", kind: "per", ...chart(periods) },
    ].filter(Boolean);
  }
}
