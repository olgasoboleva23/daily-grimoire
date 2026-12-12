import { Collection } from "#/shared/db/collection.js";
import { readPreferences, writePreferences } from "#/shared/db/preferences.js";
import { pomodoro } from "#/shared/db/tables.js";

/** @typedef {import("../timer.js").PomodoroData} PomodoroData */

export const readTimer = reader => readPreferences(reader, pomodoro);

export const readPomodoro = () => Collection.read(readTimer);

/** @param {(data: PomodoroData) => PomodoroData} change */
export const editPomodoro = change => Collection.write("pomodoro", reader =>
  writePreferences(reader, pomodoro, change(readTimer(reader))));
