// @ts-check
// Save timer state and finished sessions in order, retaining minutes after a failed write.
import { todayYmd } from "#/shared/lib/dates.js";
import { readPomodoro, writePomodoro } from "../model/repository/pomodoro.js";

/** @typedef {import("../model/timer.js").PomodoroData} PomodoroData */

// today's stats in the saved json: a new day starts them over; a finished focus adds its minutes,
// a finished meditation its own (stats.meditation)
/**
 * @param {PomodoroData} data
 * @param {number} min
 * @param {string} today
 * @param {import("../model/timer.js").SessionType} kind
 */
export function addStats(data, min, today, kind = "focus") {
  if (data.stats?.date !== today) data.stats = { date: today, sessions: 0, minutes: 0 };
  if (!min) return data;
  const to = kind === "meditation"
    ? (data.stats.meditation ??= { sessions: 0, minutes: 0 }) : data.stats;

  to.sessions++;
  to.minutes += min;
  return data;
}

// the save: settings, the current session, mini and today's stats (a finished focus session adds
// its minutes, a meditation its own: `kind`). One save at a time, each reading what the one before
// wrote (a finished session and the ⇄ click at once); the minutes of finished sessions a failed
// save didn't write go with the next save
let queue = Promise.resolve();
/** @type {{ min: number, kind: "focus" | "meditation" }[]} */
const unsaved = [];

/** @param {PomodoroData} state @param {number} min @param {"focus" | "meditation"} kind */
export function save({ settings, current, mini }, min = 0, kind = "focus") {
  if (min) unsaved.push({ min, kind });
  const write = queue.then(async () => {
    const sessions = unsaved.splice(0);

    try {
      const data = addStats(await readPomodoro(), 0, todayYmd());
      Object.assign(data, { settings, current });
      if (mini !== undefined) data.mini = mini;
      for (const s of sessions) addStats(data, s.min, todayYmd(), s.kind);
      await writePomodoro(data);
    } catch (e) {
      unsaved.unshift(...sessions);
      throw e;
    }
  });
  queue = write.catch(() => {});
  return write;
}
