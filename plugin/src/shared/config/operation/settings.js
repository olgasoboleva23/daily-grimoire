import { Setting } from "../setting.js";

export const saveConfig = patch =>
  Setting.transaction(transaction => Setting.patch(transaction, patch));
