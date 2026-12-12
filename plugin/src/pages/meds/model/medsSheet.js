// Table rows, dose counts and intake instructions for the selected course and date.
import { d } from "#/shared/i18n/index.js";
import { addDays } from "#/shared/lib/dates.js";
import { inRanges } from "#/shared/lib/ranges.js";
import { MEAL_TEXT } from "#/entities/course/index.js";
import * as meds from "../lib/meds.js";

const MEALS = [...Object.values(MEAL_TEXT), ""];

export class MedsSheet {
  constructor(course, today, pending = new Map()) {
    const { columns, days, marks, dayNotes, start } = course;

    this.course = course;
    this._columns = columns.map(({ days: _days, ranges: _ranges, ...column }) => column);
    this._rows = Array.from({ length: days }, (_, i) => {
      const date = addDays(start, i);

      return {
        date, label: d(date, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }),
        when: date < today ? "past" : date === today ? "today" : "future",
        marks: columns.map(c => {
          if (!inRanges(c.ranges, i + 1)) return null;
          const dose = marks[date]?.[c.key];
          const mark = pending.get(`${date}:${c.key}`)?.mark ?? dose?.mark ?? "☐";

          return { id: dose?.id ?? null, key: c.key, mark };
        }),
        noteId: dayNotes[date]?.id ?? null, note: dayNotes[date]?.note ?? "",
      };
    });
    this.todayIndex = this.rows.findIndex(row => row.when === "today");
    this.elapsedMarks = this.rows.filter(row => row.when !== "future")
      .flatMap(row => row.marks).filter(Boolean);
  }

  get columns() { return this._columns; }
  get rows() { return this._rows; }
  get days() { return this.rows.length; }
  get taken() { return this.elapsedMarks.filter(cell => cell.mark === "✅").length; }
  get due() { return this.elapsedMarks.length; }
  get day() {
    if (this.todayIndex >= 0) return this.todayIndex + 1;
    return this.rows[0].when === "past" ? this.days + 1 : 0;
  }

  get today() {
    const row = this.rows[this.todayIndex];

    if (!row) return null;
    return Object.entries(meds.TIMES).map(([time, label]) => ({
      label,
      items: this.columns.flatMap((c, col) => c.time === time && row.marks[col]
        ? [{ col, key: c.key, name: c.name, mark: row.marks[col].mark }] : []),
    })).filter(group => group.items.length);
  }

  get intake() {
    const doses = this.course.meds.flatMap(m => (m.times.length ? m.times : [""])
      .map(time => ({ medicine: m, time })));

    return Object.keys(meds.TIMES).flatMap(time => MEALS.map(meal => {
      const names = doses.filter(d => d.time === time && d.medicine.meal === meal)
        .map(({ medicine }) => [medicine.name, medicine.dose].filter(Boolean).join(" "));

      const label = [meds.TIMES[time], meal].filter(Boolean).join(", ");

      return names.length ? `${label}: ${names.join(", ")}` : "";
    })).filter(Boolean);
  }
}
