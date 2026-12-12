// @ts-check
// Save timer state and finished sessions in order, retaining minutes after a failed write.
import { eq } from "drizzle-orm";
import { pomodoro } from "#/shared/db/tables.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { Pomodoro } from "../model/pomodoro.js";

/** @typedef {import("../model/timer.js").PomodoroData} PomodoroData */

// today's saved stats: a new day starts them over; a finished focus adds its minutes,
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
      await Pomodoro.transaction(transaction => {
        const row = transaction.select({ stats: pomodoro.value }).from(pomodoro)
          .where(eq(pomodoro.key, "stats")).get();
        const data = /** @type {PomodoroData} */ (row ?? {});
        const today = todayYmd();
        addStats(data, 0, today);
        for (const s of sessions) addStats(data, s.min, today, s.kind);
        /** @type {PomodoroData} */
        const patch = { stats: data.stats };

        if (settings !== undefined) patch.settings = settings;
        if (current !== undefined) patch.current = current;
        if (mini !== undefined) patch.mini = mini;
        return Pomodoro.patch(transaction, patch);
      });
    } catch (e) {
      unsaved.unshift(...sessions);
      throw e;
    }
  });
  queue = write.catch(() => {});
  return write;
}
