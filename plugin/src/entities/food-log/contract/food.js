// Validate journal changes and the editable food settings.
import * as schema from "./food.yaml";
import { check } from "#/shared/lib/check.js";

export class FoodContract {
  static logEaten = input => check(schema.eaten, input);

  static removeEaten = input => check(schema.removal, input);

  static setNote = input => check(schema.note, input);

  static saveMarks = input => check(schema.marks, input);

  static setTrainingTask = input => check(schema.id, input);
}
