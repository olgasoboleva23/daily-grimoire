// A savings jar: one note per goal with "- YYYY-MM-DD 12000" deposit lines; per_payday and price
// (optional) are the note's properties. Paydays: the 16th and the 30th (a short month's last day),
// a Saturday or Sunday one on the Friday before (tested by tests/entities.test.mjs).
import { t } from "#/shared/i18n/index.js";
import { Model } from "#/shared/lib/model.js";
import { addDays, addMonths, dm, weekday } from "#/shared/lib/dates.js";
import { AMOUNT, amount, money } from "#/shared/lib/format.js";

const DAYS = [
  t("widgets.day.mon"),
  t("widgets.day.tue"),
  t("widgets.day.wed"),
  t("widgets.day.thu"),
  t("widgets.day.fri"),
  t("widgets.day.sat"),
  t("widgets.day.sun"),
];
const DEPOSIT = new RegExp(`^- (\\d{4}-\\d{2}-\\d{2}) (${AMOUNT.source})$`);

// the paydays from `from` to `to`, both "YYYY-MM-DD"
export class SavingsJar extends Model {
  constructor(record, id, props = {}) {
    super(record, id);
    this.perPayday = props.per_payday ?? null;
    this.price = props.price ?? null;
    this.deposits = record.split("\n").map(line => line.trim().match(DEPOSIT)).filter(Boolean)
      .map(match => ({ date: match[1], sum: amount(match[2]) }));
  }
  get saved() { return this.deposits.reduce((a, d) => a + d.sum, 0); }
  get pct()   { return this.price ? Math.round(this.saved / this.price * 100) : null; }
  get left()  { return this.price ? Math.max(0, this.price - this.saved) : null; }
  // the last payday up to today while its deposit isn't in (none dated on or after it): { payday,
  // sum }; else null
  due(today) {
    const payday = SavingsJar.paydays(addDays(today, -31), today).at(-1);

    const due = payday && !this.deposits.some(d => d.date >= payday);

    return due ? { payday, sum: this.perPayday } : null;
  }
  next(today, n) { return SavingsJar.paydays(addDays(today, 1), addDays(today, 62)).slice(0, n); }

  static dayLabel(date) {
    return `${DAYS[weekday(date) - 1]} ${dm(date)}`;
  }

  summaryOn(today) {
    const pct = this.pct, count = this.deposits.length, due = this.due(today);
    const grey = pct === null ? 100 : Math.max(0, 100 - pct);

    return {
      greyed: `clip-path: inset(0 0 ${100 - grey}% 0)`,
      big: pct !== null && pct >= 50
        ? t("widgets.savings.left", { sum: money(this.left) })
        : money(this.saved),
      note: pct === null
        ? t("widgets.savings.deposits", { count })
        : t("widgets.savings.percent", { pct, sum: money(this.price) }),
      fill: pct === null ? null : Math.min(100, pct),
      stamps: Array.from({ length: Math.max(8, Math.ceil((count + 1) / 8) * 8) }, (_, i) =>
        i < count),
      due: due && {
        when: due.payday === today
          ? t("widgets.savings.paydayToday")
          : t("widgets.savings.payday", { day: SavingsJar.dayLabel(due.payday) }),
        sum: due.sum ? money(due.sum) : t("widgets.savings.yourPart"),
      },
      next: this.next(today, 2).map(SavingsJar.dayLabel).join(" · "),
    };
  }

  static paydays(from, to) {
    const out = [];

    for (let month = from.slice(0, 8) + "01"; month <= to; month = addMonths(month, 1)) {
      const last = addDays(addMonths(month, 1), -1), thirtieth = month.slice(0, 8) + "30";

      for (const d of [month.slice(0, 8) + "16", last < thirtieth ? last : thirtieth]) {
        const day = addDays(d, -Math.max(0, weekday(d) - 5));

        if (day >= from && day <= to) out.push(day);
      }
    }

    return out;
  }
}
