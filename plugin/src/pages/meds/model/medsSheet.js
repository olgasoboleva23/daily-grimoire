// Table rows, dose counts and intake instructions for the selected course and date.
import { d } from "#/shared/i18n/index.js";
import { addDays, diffDays } from "#/shared/lib/dates.js";
import { MEAL_TEXT } from "#/entities/course/index.js";
import * as meds from "../lib/meds.js";

const MEALS = [...Object.values(MEAL_TEXT), ""];

export class MedsSheet {
  constructor(course, today, pending = new Map()) {
    const { columns, days, doses, dayNotes, start } = course;
    const dates = new Set(Array.from({ length: days }, (_, i) => addDays(start, i)));
    const cells = new Map();

    for (const { id, date, medicine_id, daytime, mark, scheduled } of doses) {
      dates.add(date);
      if (!cells.has(date)) cells.set(date, new Map());
      cells.get(date).set(medicine_id + daytime, {
        id, scheduled, mark: pending.get(id)?.mark ?? mark ?? "☐",
      });
    }

    for (const date of Object.keys(dayNotes)) dates.add(date);

    this.course = course;
    this._columns = columns;
    this._rows = [...dates].sort().map(date => ({
      date, label: d(date, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }),
      when: date < today ? "past" : date === today ? "today" : "future",
      marks: columns.map(c => cells.get(date)?.get(c.medicineId + c.daytime) ?? null),
      noteId: dayNotes[date]?.id ?? null, note: dayNotes[date]?.note ?? "",
    }));
    this._day = Math.max(0, Math.min(days + 1, diffDays(today, start) + 1));
    this.todayIndex = this.rows.findIndex(row => row.when === "today");
    this.elapsedMarks = this.rows.filter(row => row.when !== "future")
      .flatMap(row => row.marks).filter(cell => cell?.scheduled);
  }

  get columns() { return this._columns; }
  get rows() { return this._rows; }
  get days() { return this.course.days; }
  get taken() { return this.elapsedMarks.filter(cell => cell.mark === "✅").length; }
  get due() { return this.elapsedMarks.length; }
  get day() { return this._day; }

  get today() {
    const row = this.rows[this.todayIndex];

    if (!row) return null;
    return Object.entries(meds.TIMES).map(([time, label]) => ({
      label,
      items: this.columns.flatMap((c, col) => c.time === time && row.marks[col]?.scheduled
        ? [{ col, id: row.marks[col].id, name: c.name, mark: row.marks[col].mark }] : []),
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
