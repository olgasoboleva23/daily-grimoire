// @ts-check
// Read and write the single JSON file that stores the timer.
import { POMODORO } from "#/shared/config/index.js";
import { app } from "#/shared/host/index.js";
import { readJson } from "#/shared/vault/index.js";

/** @typedef {import("../timer.js").PomodoroData} PomodoroData */

/** @returns {Promise<PomodoroData>} */
export const readPomodoro = () => readJson(POMODORO, {});

/** @param {PomodoroData} data */
export const writePomodoro = data =>
  app.vault.adapter.write(POMODORO, JSON.stringify(data, null, 2));
