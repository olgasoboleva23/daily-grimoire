import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { fail, ok } from "#/shared/lib/check.js";
import { todayYmd } from "#/shared/lib/dates.js";
import * as contract from "../contract/journal.js";
import { journals } from "../model/repository/journals.js";

const active = current => current.deleted ? fail("that journal is gone") : ok(current);

class JournalOperations extends RecordOperations {
  missingRecordMessage = "that journal is gone";

  createJournal = values => this.add(contract.journal(values), "j");

  logBody = (id, level, reasons, date = todayYmd()) =>
    this.apply(contract.entry(level, reasons, date), ({ date, ...entry }) =>
      this.change(id, active, current => ({
        ...current, entries: { ...current.entries, [date]: entry },
      })));

  // Keep the history recoverable, as with deleted recipes.
  removeJournal = id => this.change(id, active, current => ({ ...current, deleted: true }));
}

export const { createJournal, logBody, removeJournal } = new JournalOperations(journals);
