import { todayYmd } from "#/shared/lib/dates.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/journal.js";
import { Journal } from "../model/journal.js";
import { and, eq, sql } from "drizzle-orm";
import {
  journals, journal_entries as entries, journal_reasons as reasons,
  journal_reason_options as options, journal_entry_reasons as selections,
} from "#/shared/db/tables.js";

const active = sql`${journals.is_deleted} IS NOT 1`;

function saveReasons(orm, table, owner, labels, previous = []) {
  for (const [position, label] of labels.entries()) {
    if (previous[position]?.label === label) continue;
    const added = orm.insert(reasons).values({ label }).onConflictDoNothing()
      .returning({ id: reasons.id }).get();
    const reason = added ?? orm.select({ id: reasons.id }).from(reasons)
      .where(eq(reasons.label, label)).get();

    if (previous[position])
      orm.update(table).set({ reason_id: reason.id })
        .where(eq(table.id, previous[position].id)).run();
    else orm.insert(table).values({ ...owner, reason_id: reason.id, position }).run();
  }

  for (const row of previous.slice(labels.length))
    orm.delete(table).where(eq(table.id, row.id)).run();
}

export function createJournal(values) {
  const result = contract.journal(values);

  if (!result.valid) return say(result.problem);
  const { name, reasons: labels, lag } = result.value;

  return Journal.transaction(orm => {
    const { id } = orm.insert(journals).values({ name, lag }).returning({ id: journals.id }).get();
    saveReasons(orm, options, { journal_id: id }, labels);
    return id;
  });
}

export async function logBody(id, level, selectedReasons, date = todayYmd(), entryId) {
  const result = contract.entry(level, selectedReasons, date);

  if (!result.valid) return say(result.problem);
  const labels = result.value.reasons;

  return await Journal.transaction(orm => {
    const journal = orm.select({ id: journals.id }).from(journals)
      .where(and(eq(journals.id, id), active)).get();

    if (!journal) return false;
    const owner = and(eq(entries.journal_id, id), eq(entries.date, date));
    const existing = orm.select().from(entries)
      .where(and(owner, entryId != null ? eq(entries.id, entryId) : undefined)).get();

    if (entryId != null && !existing) return false;
    const row = existing ?? orm.insert(entries).values({ journal_id: id, date, level })
      .returning({ id: entries.id }).get();

    if (existing && existing.level !== level)
      orm.update(entries).set({ level }).where(eq(entries.id, row.id)).run();
    const previous = orm.select({ id: selections.id, label: reasons.label })
      .from(selections).innerJoin(reasons, eq(reasons.id, selections.reason_id))
      .where(eq(selections.entry_id, row.id)).orderBy(selections.position).all();
    saveReasons(orm, selections, { entry_id: row.id }, labels, previous);
    return true;
  }) || say("that journal is gone");
}

export const removeJournal = async id =>
  await Journal.transaction(orm =>
    Boolean(orm.update(journals).set({ is_deleted: true }).where(and(eq(journals.id, id), active))
    .returning({ id: journals.id }).get())) || say("that journal is gone");
