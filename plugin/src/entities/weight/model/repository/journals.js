import { and, between, eq, sql } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import {
  journals, journal_entries as entries, journal_reasons as reasons,
  journal_reason_options as options, journal_entry_reasons as selections,
} from "#/shared/db/tables.js";
import { addDays } from "#/shared/lib/dates.js";

/** @typedef {{ date: string, level: number, reasons: string[] }} JournalEntry */
/** @typedef {{ id: number, name: string, lag: number, reasons: string[],
 * entries: Map<string, JournalEntry> }} Journal */

const active = sql`${journals.is_deleted} IS NOT 1`;

function entriesFor(orm, id, from, to) {
  const rows = orm.select({ date: entries.date, level: entries.level, label: reasons.label })
    .from(entries).leftJoin(selections, eq(selections.entry_id, entries.id))
    .leftJoin(reasons, eq(reasons.id, selections.reason_id))
    .where(and(eq(entries.journal_id, id), from ? between(entries.date, from, to) : undefined))
    .orderBy(entries.date, selections.position)
    .all();
  const dates = new Map();

  for (const { date, level, label } of rows) {
    if (!dates.has(date)) dates.set(date, { date, level, reasons: [] });
    if (label !== null) dates.get(date).reasons.push(label);
  }

  return [...dates.values()];
}

function saveReasons(orm, table, owner, labels) {
  for (const [position, label] of labels.entries()) {
    const added = orm.insert(reasons).values({ label }).onConflictDoNothing()
      .returning({ id: reasons.id }).get();
    const reason = added ?? orm.select({ id: reasons.id }).from(reasons)
      .where(eq(reasons.label, label)).get();
    orm.insert(table).values({ ...owner, reason_id: reason.id, position }).run();
  }
}

/** @param {number} id @returns {Promise<JournalEntry[]>} */
export const readJournalHistory = id => Collection.read(({ orm }) => entriesFor(orm, id));

/**
 * @param {{ from?: string, to?: string, day?: string, food?: boolean }} options
 * @returns {Promise<Journal[]>}
 */
export function readJournals({ from, to, day, food = false } = {}) {
  return Collection.read(({ orm }) => orm.select().from(journals).where(active).all()
    .map(({ id, name, lag }) => {
      const start = from && food ? addDays(from, lag) : from;
      const end = to && food ? addDays(to, lag) : to;
      const rows = entriesFor(orm, id, start ?? day, end ?? day);
      const labels = orm.select({ label: reasons.label }).from(options)
        .innerJoin(reasons, eq(reasons.id, options.reason_id)).where(eq(options.journal_id, id))
        .orderBy(options.position).all();

      if (day && start && end && (day < start || day > end))
        rows.push(...entriesFor(orm, id, day, day));
      return { id, name, lag, reasons: labels.map(row => row.label),
        entries: new Map(rows.map(entry => [entry.date, entry])) };
    }).sort((a, b) => a.name.localeCompare(b.name)));
}

export function addJournal({ name, reasons: labels, lag }) {
  return Collection.write("journals", ({ orm }) => {
    const { id } = orm.insert(journals).values({ name, lag }).returning({ id: journals.id }).get();
    saveReasons(orm, options, { journal_id: id }, labels);
    return id;
  });
}

export function saveJournalEntry(id, { date, level, reasons: labels }) {
  return Collection.write("journals", ({ orm }) => {
    const journal = orm.select({ id: journals.id }).from(journals)
      .where(and(eq(journals.id, id), active)).get();

    if (!journal) return false;
    const row = orm.insert(entries).values({ journal_id: id, date, level })
      .onConflictDoUpdate({ target: [entries.journal_id, entries.date], set: { level } })
      .returning({ id: entries.id }).get();
    orm.delete(selections).where(eq(selections.entry_id, row.id)).run();
    saveReasons(orm, selections, { entry_id: row.id }, labels);
    return true;
  });
}

export const hideJournal = id => Collection.write("journals", ({ orm }) =>
  Boolean(orm.update(journals).set({ is_deleted: 1 }).where(and(eq(journals.id, id), active))
    .returning({ id: journals.id }).get()));
