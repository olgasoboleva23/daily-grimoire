import { t } from "#/shared/i18n/index.js";
import { JournalEntry } from "../model/journalEntry.js";
import { JournalReason } from "../model/journalReason.js";
import { JournalReasonOption } from "../model/journalReasonOption.js";
import { JournalEntryReason } from "../model/journalEntryReason.js";
import { addDays, todayYmd } from "#/shared/lib/dates.js";
import { say } from "#/shared/ui/notice.js";
import { JournalContract } from "../contract/journal.js";
import { Journal } from "../model/journal.js";
import { and, between, eq, inArray, sql } from "drizzle-orm";
import {
  writeOrderedLinks, journals, journal_entries as entries, journal_reasons as reasons,
  journal_reason_options as options, journal_entry_reasons as selections,
} from "#/shared/db/index.js";

/** @typedef {{ id: number, date: string, level: number, reasons: string[] }} JournalEntryData */
/** @typedef {{ id: number, name: string, lag: number, reasons: string[],
 * entries: Map<string, JournalEntryData> }} JournalData */

const active = sql`${journals.is_deleted} IS NOT 1`;

class JournalOperations {
  static #entriesFor(id, from, to) {
    const rows = JournalEntry.select({ id: entries.id, date: entries.date, level: entries.level,
      label: reasons.label }).leftJoin(selections, eq(selections.entry_id, entries.id))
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

  static readJournalHistory(id) {
    return Journal.read(() => JournalOperations.#entriesFor(id));
  }

  /** @returns {JournalData[]} */
  static readJournalRange({ from, to, day, food = false } = {}) {
    return Journal.select().where(active).all()
      .map(({ id, name, lag }) => {
        const start = from && food ? addDays(from, lag) : from;
        const end = to && food ? addDays(to, lag) : to;
        const rows = JournalOperations.#entriesFor(id, start ?? day, end ?? day);
        const labels = JournalReasonOption.select({ label: reasons.label })
          .innerJoin(reasons, eq(reasons.id, options.reason_id)).where(eq(options.journal_id, id))
          .orderBy(options.position).all();

        if (day && start && end && (day < start || day > end))
          rows.push(...JournalOperations.#entriesFor(id, day, day));
        return { id, name, lag, reasons: labels.map(row => row.label),
          entries: new Map(rows.map(entry => [entry.date, entry])) };
      }).sort((a, b) => a.name.localeCompare(b.name));
  }

  static #saveReasons(model, owner, id, labels) {
    const wanted = [...new Set(labels)];
    const stored = JournalReason.select().where(inArray(reasons.label, wanted)).all();
    const byLabel = new Map(stored.map(row => [row.label, row.id]));

    for (const label of wanted) {
      if (!byLabel.has(label))
        byLabel.set(label, JournalReason.insert().values({ label }).returning().get().id);
    }

    const ids = labels.map(label => byLabel.get(label));
    writeOrderedLinks(model, owner, id, model.table.reason_id, ids);
  }

  static createJournal(values) {
    const result = JournalContract.create(values);

    if (!result.valid) return say(result.problem);
    const { name, reasons: labels, lag } = result.value;

    return Journal.transaction(() => {
      const { id } = Journal.insert().values({ name, lag })
        .returning({ id: journals.id }).get();
      JournalOperations.#saveReasons(JournalReasonOption, options.journal_id, id, labels);
      return id;
    });
  }

  static async logBody(id, level, selectedReasons, date = todayYmd(), entryId) {
    const result = JournalContract.entry(level, selectedReasons, date);

    if (!result.valid) return say(result.problem);
    const labels = result.value.reasons;

    return await Journal.transaction(() => {
      const journal = Journal.select({ id: journals.id })
        .where(and(eq(journals.id, id), active)).get();

      if (!journal) return false;
      const owner = and(eq(entries.journal_id, id), eq(entries.date, date));
      const existing = JournalEntry.select()
        .where(and(owner, entryId != null ? eq(entries.id, entryId) : undefined)).get();

      if (entryId != null && !existing) return false;
      const row = existing ?? JournalEntry.insert().values({ journal_id: id, date, level })
        .returning({ id: entries.id }).get();

      if (existing && existing.level !== level)
        JournalEntry.updateTable().set({ level }).where(eq(entries.id, row.id)).run();
      JournalOperations.#saveReasons(JournalEntryReason, selections.entry_id, row.id, labels);
      return true;
    }) || say(t("widgets.journal.gone"));
  }

  static removeJournal = async id =>
    await Journal.transaction(() =>
      Boolean(Journal.updateTable()
        .set({ is_deleted: true }).where(and(eq(journals.id, id), active))
      .returning({ id: journals.id }).get())) || say(t("widgets.journal.gone"));
}

export const {
  readJournalHistory, readJournalRange, createJournal, logBody, removeJournal,
} = JournalOperations;
