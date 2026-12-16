// The stable goal key, its schedule, reminder and window values.
import * as schema from "./goal.yaml";
import { check, ok } from "#/shared/lib/check.js";

export class GoalContract {
  static create(formValues) {
    const result = check(schema.goal, formValues);

    if (!result.valid) return result;
    const { key, name, days, perWeek, min, plan, remind } = result.value;
    const scheduled = days?.length ? [...new Set(days)].sort() : null;

    return ok({
      key, name, days: scheduled, per_week: scheduled ? null : perWeek || null,
      min: min || null, plan: plan || null, remind,
    });
  }

  static update(formValues, originalGoal) {
    return this.create({ ...formValues, key: originalGoal.key });
  }
}
