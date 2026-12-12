import { Collection } from "../../db/collection.js";
import { patchSettings } from "../repository/settings.js";

export const saveConfig = patch =>
  Collection.write("settings", reader => patchSettings(reader, patch));
