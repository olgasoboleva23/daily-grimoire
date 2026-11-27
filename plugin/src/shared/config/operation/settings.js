// Check the merged settings before writing and publish only the successfully saved model.
import { storedSettings } from "../contract.js";
import { editSettings } from "../repository/settings.js";
import { Settings } from "../settings.js";
import { replaceSettings } from "../store/settings.js";

export async function saveConfig(patch) {
  let merged, next;

  await editSettings(current => {
    merged = { ...current, ...patch };

    next = new Settings(storedSettings(merged));
    return merged;
  });
  replaceSettings(next);
  return merged;
}
