// Mana for one cycle day and its descriptions on the Cycle and XP cards.
import { t } from "#/shared/i18n/index.js";

export class Mana {
  constructor({ value, phase }, day, up, phases) {
    this.value = value;
    this.max = 4;
    this.phase = phase;
    this.day = day;
    this.up = up;
    this.phases = phases;
  }

  // Ovulation is 14 days before the next start. Its phase includes the five days before it
  // and the following day. Short cycles can skip phases.
  static phasesFor(length, period) {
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

  // MP on a day uses the day, length, period and isPeriod returned by the journal, or null without
  // a cycle log. The logged period wins; beyond the usual cycle length it stays before
  // the period. up: the next rise this cycle ({ value, in: days }), null at the top
  static fromCycle(cycle) {
    if (!cycle) return null;
    const { day, length, period, isPeriod } = cycle, phases = Mana.phasesFor(length, period);
    let i = phases.findIndex(p => day <= p.to);

    if (i < 0) i = phases.length - 1;
    let now = phases[i];

    if (isPeriod) now = phases[0];
    else if (now.phase === "period") now = phases[1] ?? now;
    const next = phases.slice(i + 1).find(p => p.value > now.value);
    const up = next ? { value: next.value, in: next.from - day } : null;

    return new Mana(now, day, up, phases);
  }

  get phaseLabel() { return t(`widgets.cycle.phases.${this.phase}`); }

  get line() {
    const rise = this.up ? t("widgets.cycle.rise", { value: this.up.value, days: this.up.in }) : "";

    return t("widgets.cycle.mana", {
      value: this.value, max: this.max, phase: this.phaseLabel, rise,
    });
  }

  get table() {
    return this.phases.map(({ from, to, value, phase }) =>
      t("widgets.cycle.phaseRow", { from, to, value, phase: t(`widgets.cycle.phases.${phase}`) })
    ).join("\n");
  }
}
