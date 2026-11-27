// The stable goal key, its schedule, reminder and window values.
import * as schema from "./goal.yaml";
import { check, fail } from "#/shared/lib/check.js";

export function goal(values, existing) {
  const result = check(schema.goal, values);

  if (!result.valid) return result;
  const value = result.value;

  if (existing && Object.hasOwn(existing, value.key)) return fail("that goal key is taken");
  value.min ||= null;
  value.plan ||= null;
  return result;
}

export function goalRecord({ name, days, perWeek, min, plan, remind }) {
  const scheduled = days?.length ? [...new Set(days)].sort() : null;

  return {
    name, days: scheduled, ...(!scheduled && perWeek ? { perWeek } : {}), min, plan, remind,
  };
}
