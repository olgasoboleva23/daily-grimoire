// Open the shared viewer with the card's title and dated values.
import { openWindow } from "#/shared/ui/Window/index.ts";
import HistoryWindow from "./index.vue";

export const openHistory = (title, entries, { editable = false } = {}) =>
  openWindow(HistoryWindow, { title, entries, editable });
