import { Platform } from "obsidian";
import { t } from "#/shared/i18n/index.js";

// Resolve desktop modules only on the desktop, as in the Pomodoro player.
const ELECTRON = "electron";
const FS = "node:fs/promises";

// Never stage a copy in the vault. Only a confirmed file write returns a saved path.
export async function saveFile(name, text) {
  const extension = name.split(".").at(-1);

  if (!Platform.isMobile) {
    const { dialog } = window.require(ELECTRON).remote;
    const { canceled, filePath } = await dialog.showSaveDialog({
      defaultPath: name,
      filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
      properties: ["showOverwriteConfirmation"],
    });

    if (canceled || !filePath) return;
    await window.require(FS).writeFile(filePath, text, "utf8");
    return filePath;
  }

  try {
    if (window.showSaveFilePicker) {
      const file = await window.showSaveFilePicker({ suggestedName: name });
      const stream = await file.createWritable();

      await stream.write(text);
      await stream.close();
      return file.name;
    }

    const type = extension === "csv" ? "text/csv" : "text/plain";
    const files = [new File([text], name, { type })];

    if (!navigator.share || !navigator.canShare?.({ files }))
      throw new Error(t("common.export.unavailable"));
    // The system share sheet can offer Save to Files. It doesn't report what the user picked.
    await navigator.share({ files });
  } catch (error) {
    if (error.name !== "AbortError") throw error;
  }
}
