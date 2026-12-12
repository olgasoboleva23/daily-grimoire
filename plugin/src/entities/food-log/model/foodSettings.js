// Food mark definitions and the task linked to the training column.
import { t as tr } from "#/shared/i18n/index.js";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { food_settings as settings } from "#/shared/db/tables.js";

export const DEFAULT_MARKS = [
  { id: 1, icon: "🍫", name: tr("planning.recipes.defaultCocoa") },
  { id: 2, icon: "🥛", name: tr("planning.recipes.defaultMilk") },
  { id: 3, icon: "🥛↓", name: tr("planning.recipes.defaultLactoseFreeMilk") },
];

export class FoodSettings extends RecordModel {
  static scope = "food-settings";
  static table = settings;

  get marks() { return this.record.marks ?? DEFAULT_MARKS; }
  get task() { return this.record.task; }
}
