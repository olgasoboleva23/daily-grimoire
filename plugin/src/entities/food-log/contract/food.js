// Validate journal changes and the editable food settings.
import * as schema from "./food.yaml";
import { t } from "#/shared/i18n/index.js";
import { check, fail } from "#/shared/lib/check.js";

export class FoodContract {
  static logEaten = input => check(schema.eaten, input);

  static plan = input => check(schema.plan, input);

  static status = input => check(schema.status, input);

  static end(from, to) {
    const result = check(schema.date, to);

    return result.valid && to < from ? fail(t("common.export.invalid")) : result;
  }

  static removeEaten = input => check(schema.removal, input);

  static setNote = input => check(schema.note, input);

  static saveMarks = input => check(schema.marks, input);

  static setTrainingTask = input => check(schema.id, input);
}
