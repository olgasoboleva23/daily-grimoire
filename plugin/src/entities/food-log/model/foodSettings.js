// Food mark definitions and the task linked to the training column.
import { RecordModel } from "#/shared/lib/recordModel.js";
import { food_settings as settings } from "#/shared/db/tables.js";

export const DEFAULT_MARKS = [
  { id: 1, icon: "🍫", name: "какао" },
  { id: 2, icon: "🥛", name: "молоко" },
  { id: 3, icon: "🥛↓", name: "безлактозное молоко" },
];

export class FoodSettings extends RecordModel {
  static scope = "food-settings";
  static table = settings;

  get marks() { return this.record.marks ?? DEFAULT_MARKS; }
  get task() { return this.record.task; }
}
