import { Preference } from "#/shared/db/preference.js";
import { pomodoro } from "#/shared/db/tables.js";

export class Pomodoro extends Preference {
  static table = pomodoro;
  static scope = "pomodoro";
}
