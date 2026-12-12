import { t } from "#/shared/i18n/index.js";
// Ask before deleting: the kit's ConfirmWindow, its lines ({ name, text }) as label rows.
// Resolves true on the button (or Enter), false when the window is closed.
import { openWindow } from "#/shared/ui/Window/index.ts";
import ConfirmWindow from "./index.vue";

export const confirm = async (title, lines = [], submit = t("common.actions.delete")) =>
  await openWindow(ConfirmWindow, { title, lines, submit }) === true;
