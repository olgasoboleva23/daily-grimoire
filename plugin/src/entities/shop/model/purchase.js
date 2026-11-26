// One purchase line, whose last field is its cost.
import { Record } from "#/shared/lib/record.js";
import { amount } from "#/shared/lib/format.js";

export class Purchase extends Record {
  get line() { return this.record; }

  get cost() { return amount(this.line.split("|").at(-1)) ?? 0; }

  static balance(gold, lines) {
    const spent = [...lines].reduce((total, line) => total + new Purchase(line).cost, 0);

    return gold - spent;
  }
}
