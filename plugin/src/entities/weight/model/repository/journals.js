import { Collection } from "#/shared/db/collection.js";
import { addDays } from "#/shared/lib/dates.js";
import { nextId } from "#/shared/lib/ids.js";

/** @typedef {{ date: string, level: number, reasons: string[] }} JournalEntry */
/** @typedef {{ id: string, name: string, lag: number, reasons: string[],
 * entries: Map<string, JournalEntry> }} Journal */

const archived = { deleted: 1 };

function entriesFor(select, id, from, to) {
  const rows = select("journal_entries", {
    columns: ["date", "level", "reasons"],
    where: { journal_id: id },
    between: from ? ["date", from, to] : undefined,
    orderBy: ["date"],
  });

  return rows.map(({ date, level, reasons }) => ({
    date, level, reasons: JSON.parse(reasons),
  }));
}

/** @param {string} id @returns {Promise<JournalEntry[]>} */
export const readJournalHistory = id =>
  Collection.read(({ select }) => entriesFor(select, id));

/**
 * @param {{ from?: string, to?: string, day?: string, food?: boolean }} options
 * @returns {Promise<Journal[]>}
 */
export function readJournals({ from, to, day, food = false } = {}) {
  return Collection.read(({ select }) => select("journals", {
    columns: ["id", "name", "lag", "reasons"], whereNot: archived,
  }).map(({ id, name, lag, reasons }) => {
    const start = from && food ? addDays(from, lag) : from;
    const end = to && food ? addDays(to, lag) : to;
    const rows = entriesFor(select, id, start ?? day, end ?? day);

    // A distant dashboard day is a second indexed lookup outside the chart interval.
    if (day && start && end && (day < start || day > end))
      rows.push(...entriesFor(select, id, day, day));
    return { id, name, lag, reasons: JSON.parse(reasons),
      entries: new Map(rows.map(entry => [entry.date, entry])) };
  }).sort((a, b) => a.name.localeCompare(b.name)));
}

export function addJournal({ name, reasons, lag }) {
  return Collection.write("journals", ({ select, insert }) => {
    const id = nextId("j", select("journals", { columns: ["id"] }).map(row => row.id));
    insert("journals", { id, name, reasons: JSON.stringify(reasons), lag });
    return id;
  });
}

export function saveJournalEntry(id, { date, level, reasons }) {
  return Collection.write("journals", ({ select, upsert }) => {
    const [journal] = select("journals", { columns: ["id"], where: { id }, whereNot: archived });

    if (!journal) return false;
    return upsert("journal_entries", {
      journal_id: id, date, level, reasons: JSON.stringify(reasons),
    }, ["journal_id", "date"]) === 1;
  });
}

export const hideJournal = id => Collection.write("journals", ({ update }) =>
  update("journals", archived, { id }, { whereNot: archived }) === 1);
