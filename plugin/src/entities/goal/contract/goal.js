// Read a Goals.md list item and validate its stored fields.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";

const DAY_NAMES = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
const DAY_NAMES_EN = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

function readFields(text) {
  const field = k =>
    text.match(new RegExp(`(?:^|\\s)${k}::[ \\t]*(.*)`, "m"))?.[1].trim() || null;
  const name = field("name"), key = field("key");

  const daysRaw = field("days");
  const days = daysRaw
    ? daysRaw.toLowerCase().split(/[,\s]+/)
      .map(d => (DAY_NAMES.indexOf(d) + 1) || (DAY_NAMES_EN.indexOf(d.slice(0, 3)) + 1))
      .filter(Boolean)
    : null;

  return {
    name, key, days, perWeek: days ? null : Number(field("perWeek")) || null,
    min: field("min"), plan: field("plan"), remind: field("remind") ?? "18:00",
  };
}

const goalSchema = v.pipe(v.string(), v.transform(readFields), v.object({
  name: v.pipe(v.string(), v.nonEmpty()),
  key: v.pipe(v.string(), v.nonEmpty()),
  days: v.nullable(v.array(v.number())),
  perWeek: v.nullable(v.number()),
  min: v.nullable(v.string()),
  plan: v.nullable(v.string()),
  remind: v.string(),
}));

export const goal = text => check(goalSchema, text);
