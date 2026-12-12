import { todayYmd } from "#/shared/lib/dates.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/journal.js";
import { addJournal, hideJournal, saveJournalEntry } from "../model/repository/journals.js";

export function createJournal(values) {
  const result = contract.journal(values);

  return result.valid ? addJournal(result.value) : say(result.problem);
}

export async function logBody(id, level, reasons, date = todayYmd()) {
  const result = contract.entry(level, reasons, date);

  if (!result.valid) return say(result.problem);
  return await saveJournalEntry(id, result.value) || say("that journal is gone");
}

export const removeJournal = async id => await hideJournal(id) || say("that journal is gone");
