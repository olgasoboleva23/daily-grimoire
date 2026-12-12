import { Preference } from "../db/preference.js";

export class Setting extends Preference {
  static kind = "settings";
  static scope = "settings";
}
