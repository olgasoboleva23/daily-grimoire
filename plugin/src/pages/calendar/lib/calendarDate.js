import { d } from "#/shared/i18n/index.js";

export function calendarDate(day, options = { day: "numeric", month: "long" }) {
  return d(new Date(day), { ...options, timeZone: "UTC" });
}
