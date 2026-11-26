// The stable goal key, its schedule, reminder and window values.
import * as v from "valibot";
import { check, fail } from "#/shared/lib/check.js";

const note = v.pipe(v.nullish(v.string(), ""), v.trim(), v.transform(text => text || null));
const goalSchema = v.object({
  key: v.pipe(v.string(), v.trim(), v.regex(/^[a-z0-9-]+$/, "use a-z, 0-9 or - for the key")),
  name: v.pipe(v.string(), v.trim(), v.nonEmpty("enter a goal name")),
  days: v.nullish(v.array(v.picklist([1, 2, 3, 4, 5, 6, 7])), null),
  perWeek: v.nullish(v.pipe(v.number(), v.integer(), v.minValue(1)), null),
  min: note, plan: note,
  remind: v.pipe(v.string(), v.regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "enter a time as HH:MM")),
});

export function goal(values, existing) {
  const result = check(goalSchema, values);

  if (!result.valid) return result;
  if (existing && Object.hasOwn(existing, result.value.key)) return fail("that goal key is taken");
  return result;
}

export function goalRecord({ name, days, perWeek, min, plan, remind }) {
  const scheduled = days?.length ? [...new Set(days)].sort() : null;

  return {
    name, days: scheduled, ...(!scheduled && perWeek ? { perWeek } : {}), min, plan, remind,
  };
}
