// The records in tasks.json and their stale-checked, merged writes.
import { say } from "#/shared/ui/notice.js";
import { TASK_RECORDS } from "#/shared/config/index.js";
import { app } from "#/shared/host/index.js";
import { collection } from "#/shared/vault/index.js";

export const records = collection(TASK_RECORDS);

// tasks.json parsed ({} when missing); null and a notice when it isn't valid JSON
export async function recordsFromDisk() {
  try {
    const file = app.vault.getFileByPath(TASK_RECORDS);
    const text = file && await app.vault.read(file);

    return JSON.parse(text || "{}");
  } catch {
    say("tasks.json isn't valid JSON — task not saved");
    return null;
  }
}
