import { and, between, eq, sql } from "drizzle-orm";
import { DbModel } from "#/shared/db/dbModel.js";
import {
  journals, journal_entries as entries, journal_reasons as reasons,
  journal_reason_options as options, journal_entry_reasons as selections,
} from "#/shared/db/tables.js";
import { addDays } from "#/shared/lib/dates.js";

/** @typedef {{ id: number, date: string, level: number, reasons: string[] }} JournalEntry */
/** @typedef {{ id: number, name: string, lag: number, reasons: string[],
 * entries: Map<string, JournalEntry> }} JournalData */

const active = sql`${journals.is_deleted} IS NOT 1`;

export class Journal extends DbModel {
  static scope = "journals";
  static table = journals;

  static entriesFor(orm, id, from, to) {
    const rows = orm.select({ id: entries.id, date: entries.date, level: entries.level,
      label: reasons.label })
      .from(entries).leftJoin(selections, eq(selections.entry_id, entries.id))
      .leftJoin(reasons, eq(reasons.id, selections.reason_id))
      .where(and(eq(entries.journal_id, id), from ? between(entries.date, from, to) : undefined))
      .orderBy(entries.date, selections.position)
      .all();
    const dates = new Map();

    for (const { id, date, level, label } of rows) {
      if (!dates.has(date)) dates.set(date, { id, date, level, reasons: [] });
      if (label !== null) dates.get(date).reasons.push(label);
    }

    return [...dates.values()];
  }

  static history(id) {
    return this.read(orm => this.entriesFor(orm, id));
  }

  /** @returns {JournalData[]} */
  static readWindow(orm, { from, to, day, food = false } = {}) {
    return orm.select().from(journals).where(active).all()
      .map(({ id, name, lag }) => {
        const start = from && food ? addDays(from, lag) : from;
        const end = to && food ? addDays(to, lag) : to;
        const rows = this.entriesFor(orm, id, start ?? day, end ?? day);
        const labels = orm.select({ label: reasons.label }).from(options)
          .innerJoin(reasons, eq(reasons.id, options.reason_id)).where(eq(options.journal_id, id))
          .orderBy(options.position).all();

        if (day && start && end && (day < start || day > end))
          rows.push(...this.entriesFor(orm, id, day, day));
        return { id, name, lag, reasons: labels.map(row => row.label),
          entries: new Map(rows.map(entry => [entry.date, entry])) };
      }).sort((a, b) => a.name.localeCompare(b.name));
  }
}
