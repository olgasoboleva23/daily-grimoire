// The dates of one native Tasks recurrence rule.
import { addDays, addMonths, diffDays, weekday } from "#/shared/lib/dates.js";

const WEEKDAYS_EN = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const REPEAT_RULE = /^every (?:(\d+) )?(day|week|month|year)s?(?: on (.+?))?(?: when done)?$/i;

export class RepeatRule {
  constructor(text) {
    this.text = text.trim();
    const schedule = /^every weekday(?: when done)?$/i.test(this.text)
      ? "every week on Monday, Tuesday, Wednesday, Thursday, Friday" : this.text;
    const match = schedule.match(REPEAT_RULE);

    this.interval = Number(match?.[1] ?? 1);
    this.unit = match?.[2].toLowerCase();
    this.on = match?.[3]?.toLowerCase() ?? "";
    this.weekdays = this.unit === "week" && this.interval > 0
      ? WEEKDAYS_EN.map((name, i) => this.on.includes(name) ? i + 1 : 0).filter(Boolean) : [];
  }

  get whenDone() { return / when done$/i.test(this.text); }

  // Later in the same week, or the first eligible day in the next scheduled week.
  daysToNextWeekday(from) {
    const current = weekday(from);
    const next = this.weekdays.find(day => day > current) ?? this.weekdays[0] + this.interval * 7;

    return next - current;
  }

  // Future occurrences after from, through until, using the Tasks plugin’s recurrence rules.
  datesBetween(from, until) {
    const { interval: n, unit, on } = this;

    if (!unit || n < 1) return [];
    const out = [];

    if (unit === "week" && on) {
      if (!this.weekdays.length) return out;
      let date = from;

      while (date < until) {
        const step = this.daysToNextWeekday(date);

        if (step > diffDays(until, date)) break;
        date = addDays(date, step);
        out.push(date);
      }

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
    if (this.weekdays.length) {
      const previous = addDays(today, -1);

      return addDays(previous, this.daysToNextWeekday(previous));
    }

    return /^every (\d+ )?(day|week|month)s?( when done)?$/i.test(this.text) ? today : null;
  }

  // Tasks creates the open copy relative to today. Only historical completions need an offset.
  backdateShift(nextDate, completedOn, today) {
    if (!this.whenDone || completedOn === today) return 0;
    if (this.weekdays.length && nextDate) {
      const next = addDays(completedOn, this.daysToNextWeekday(completedOn));

      return diffDays(next, nextDate);
    }

    return diffDays(completedOn, today);
  }
}
