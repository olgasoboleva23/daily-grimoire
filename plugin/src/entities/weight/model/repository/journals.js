import { and, between, eq, sql } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { journals, journal_entries as entries } from "#/shared/db/tables.js";
import { addDays } from "#/shared/lib/dates.js";
import { nextRecordId } from "#/shared/db/query.js";

/** @typedef {{ date: string, level: number, reasons: string[] }} JournalEntry */
/** @typedef {{ id: string, name: string, lag: number, reasons: string[],
 * entries: Map<string, JournalEntry> }} Journal */

const active = sql`${journals.deleted} IS NOT 1`;

function entriesFor(orm, id, from, to) {
  const rows = orm.select({ date: entries.date, level: entries.level, reasons: entries.reasons })
    .from(entries).where(and(eq(entries.journal_id, id),
      from ? between(entries.date, from, to) : undefined)).orderBy(entries.date).all();

  return rows.map(({ date, level, reasons }) => ({
    date, level, reasons: JSON.parse(reasons),
  }));
}

/** @param {string} id @returns {Promise<JournalEntry[]>} */
export const readJournalHistory = id =>
  Collection.read(({ orm }) => entriesFor(orm, id));

/**
 * @param {{ from?: string, to?: string, day?: string, food?: boolean }} options
 * @returns {Promise<Journal[]>}
 */
export function readJournals({ from, to, day, food = false } = {}) {
  return Collection.read(({ orm }) => orm.select().from(journals).where(active).all()
    .map(({ id, name, lag, reasons }) => {
      const start = from && food ? addDays(from, lag) : from;
      const end = to && food ? addDays(to, lag) : to;
      const rows = entriesFor(orm, id, start ?? day, end ?? day);

      // A distant dashboard day is a second indexed lookup outside the chart interval.
      if (day && start && end && (day < start || day > end))
        rows.push(...entriesFor(orm, id, day, day));
      return { id, name, lag, reasons: JSON.parse(reasons),
        entries: new Map(rows.map(entry => [entry.date, entry])) };
    }).sort((a, b) => a.name.localeCompare(b.name)));
}

export function addJournal({ name, reasons, lag }) {
  return Collection.write("journals", ({ orm }) => {
    const id = nextRecordId(orm, journals, "j");
    orm.insert(journals).values({ id, name, reasons: JSON.stringify(reasons), lag }).run();
    return id;
  });
}

export function saveJournalEntry(id, { date, level, reasons }) {
  return Collection.write("journals", ({ orm }) => {
    const journal = orm.select({ id: journals.id }).from(journals)
      .where(and(eq(journals.id, id), active)).get();

    if (!journal) return false;
    const fields = { level, reasons: JSON.stringify(reasons) };
    orm.insert(entries).values({ journal_id: id, date, ...fields })
      .onConflictDoUpdate({ target: [entries.journal_id, entries.date], set: fields }).run();
    return true;
  });
}

export const hideJournal = id => Collection.write("journals", ({ orm }) =>
  Boolean(orm.update(journals).set({ deleted: 1 }).where(and(eq(journals.id, id), active))
    .returning({ id: journals.id }).get()));
