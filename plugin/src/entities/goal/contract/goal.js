// The stable goal key, its schedule, reminder and window values.
import * as schema from "./goal.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";

export function goal(values, existing) {
  const result = check(schema.goal, values);

  if (!result.valid) return result;
  const { name, days, perWeek = null, min, plan, remind } = values;
  const key = values.key.trim();

  if (existing && Object.hasOwn(existing, key)) return fail("that goal key is taken");
  return ok({ key, name: name.trim(), days: days ? [...days] : null, perWeek,
    min: min?.trim() || null, plan: plan?.trim() || null, remind });
}

export function goalRecord({ name, days, perWeek, min, plan, remind }) {
  const scheduled = days?.length ? [...new Set(days)].sort() : null;

  return {
    name, days: scheduled, ...(!scheduled && perWeek ? { perWeek } : {}), min, plan, remind,
  };
}
