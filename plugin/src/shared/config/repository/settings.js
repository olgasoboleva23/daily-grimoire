// Merge settings into the latest file, preserving fields owned by other editors.
import { CONFIG } from "../paths.js";
import { editJson, serial } from "#/shared/vault/index.js";

export const writeSettings = serial();

export const editSettings = change => editJson(CONFIG, change);
