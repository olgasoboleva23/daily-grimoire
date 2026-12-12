// Goals keyed by the same ID used in task records.
import { Records } from "#/shared/db/records.js";
import { goals as table } from "#/shared/db/tables.js";

class GoalRepository extends Records {
  decode({ name, days, per_week, min, plan, remind }) {
    return { name, days: JSON.parse(days), ...(per_week !== null && { perWeek: per_week }),
      min, plan, remind };
  }

  encode({ name, days, perWeek, min, plan, remind }) {
    return { name, days: days == null ? null : JSON.stringify(days), per_week: perWeek ?? null,
      min: min ?? null, plan: plan ?? null, remind: remind ?? null };
  }
}

export const goals = new GoalRepository(table, "goals");
