import { Preference } from "#/shared/db/preference.js";

export class Pomodoro extends Preference {
  static kind = "pomodoro";
  static scope = "pomodoro";
}
