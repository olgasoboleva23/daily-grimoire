// Food mark definitions and the task linked to the training column.
import { Record } from "#/shared/lib/record.js";

export const DEFAULT_MARKS = [
  { tag: "m1", icon: "🍫", name: "какао" },
  { tag: "m2", icon: "🥛", name: "молоко" },
  { tag: "m3", icon: "🥛↓", name: "безлактозное молоко" },
];

export class FoodSettings extends Record {
  get marks() { return this.record.marks ?? DEFAULT_MARKS; }
  get task() { return this.record.task; }
}
