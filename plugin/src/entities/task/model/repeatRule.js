// The dates of one native Tasks recurrence rule.
import { addDays, addMonths, diffDays, weekOf, weekday } from "#/shared/lib/dates.js";

const WEEKDAYS_EN = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const REPEAT_RULE = /^every (?:(\d+) )?(day|week|month|year)s?(?: on (.+?))?(?: when done)?$/i;

export class RepeatRule {
  constructor(text) { this.text = text; }

  // Future occurrences after from, through until, using the Tasks plugin’s recurrence rules.
  datesBetween(from, until) {
    const text = this.text.trim();
    const weekly = /^every weekday(?: when done)?$/i.test(text)
      ? "every week on Monday, Tuesday, Wednesday, Thursday, Friday" : text;
    const m = weekly.match(REPEAT_RULE);

    if (!m) return [];
    const n = +(m[1] ?? 1), unit = m[2].toLowerCase(), on = m[3]?.toLowerCase() ?? "";
    const out = [];

    if (unit === "week" && on) {
      const days = WEEKDAYS_EN.map((d, i) => on.includes(d) ? i + 1 : 0).filter(Boolean);
      const start = weekOf(from)[0];

      for (let d = addDays(from, 1); d <= until; d = addDays(d, 1))
        if (days.includes(weekday(d)) && Math.floor(diffDays(d, start) / 7) % n === 0) out.push(d);
      return out;
    }

    const dom = +(on.match(/\d+/)?.[0] ?? from.slice(8, 10));

    for (let k = 1; k < 1000; k++) {
      const d = unit === "day" ? addDays(from, k * n)
        : unit === "week" ? addDays(from, 7 * k * n)
        : addMonths(from, k * n * (unit === "year" ? 12 : 1), dom);

      if (d > until) break;
      out.push(d);
    }

    return out;
  }

  // the first day from `today` its rule allows: a weekday rule ("every week on Monday, …") its
  // next such day (today included), an interval rule ("every 3 days [when done]") today, any
  // other (the 1st, a year) none: the rule's own next is right
  firstDay(today) {
    if (/^every (\d+ )?weeks? on /i.test(this.text))
      return this.datesBetween(addDays(today, -1), addDays(today, 30))[0] ?? today;
    return /^every (\d+ )?(day|week|month)s?( when done)?$/i.test(this.text) ? today : null;
  }
}
