import { JOURNALS_JSON } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";
import { validateRecords } from "../../contract/journal.js";

export const journals = new Collection(JOURNALS_JSON);

export async function readJournals() {
  return Object.entries(validateRecords(await journals.all()))
    .filter(([, record]) => !record.deleted)
    .map(([id, { name, reasons, lag, entries }]) => ({
      id, name, reasons, lag,
      entries: new Map(Object.entries(entries).map(([date, entry]) => [date, { date, ...entry }])),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
