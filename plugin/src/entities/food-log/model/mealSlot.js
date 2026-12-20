import { RecordModel } from "#/shared/lib/recordModel.js";
import { meal_slots } from "#/shared/db/index.js";
import { t } from "#/shared/i18n/index.js";

export class MealSlot extends RecordModel {
  static table = meal_slots;
  static scope = "meal-slots";

  static active(id) { return this.find(id)?.is_archived === false; }

  static label(row) { return row.name ?? t("food.plan." + row.default_key); }
}
