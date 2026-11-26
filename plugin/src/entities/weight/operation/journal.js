// Save a day in a body journal or move the selected journal to the vault trash.
import { say } from "#/shared/ui/notice.js";
import { app } from "#/shared/host/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { edit } from "#/shared/vault/index.js";
import * as contract from "../contract/journal.js";
import { dayLine } from "./dayLine.js";

export function logBody(path, level, reasons) {
  const { valid, problem } = contract.entry(path, level, reasons);

  if (!valid) return say(problem);
  return edit(path, text => {
    const date = todayYmd(), suffix = reasons.length ? " " + reasons.join(", ") : "";

    return dayLine(text, contract.ENTRY, date, `- ${date} ${level}${suffix}`);
  });
}

export async function trashJournal(path) {
  const { valid, problem } = contract.journal(path);

  if (!valid) return say(problem);
  const file = app.vault.getFileByPath(path);

  if (file) await app.fileManager.trashFile(file);
}
