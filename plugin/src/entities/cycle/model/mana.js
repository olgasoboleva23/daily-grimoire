// Mana for one cycle day and its descriptions on the Cycle and XP cards.
export class Mana {
  constructor({ value, phase }, day, up, phases) {
    this.value = value;
    this.max = 4;
    this.phase = phase;
    this.day = day;
    this.up = up;
    this.phases = phases;
  }

  get line() {
    const rise = this.up ? ` · ↑${this.up.value} in ${this.up.in} d` : "";

    return `MP ${this.value}/${this.max} · ${this.phase}${rise}`;
  }

  get table() {
    return this.phases.map(p => `day ${p.from}–${p.to} · ${p.phase} · MP ${p.value}`).join("\n");
  }
}
