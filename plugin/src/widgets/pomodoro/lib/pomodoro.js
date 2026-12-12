// Read settings, presentation and statistics, restoring only a session from today.
import { todayYmd } from "#/shared/lib/dates.js";
import { Pomodoro } from "../model/pomodoro.js";

export const currentSession = saved => saved.current?.date === todayYmd() ? saved.current : null;

// the saved settings, mini and stats, and today's session (another day's starts over)
export async function loadPomodoro() {
  const saved = await Pomodoro.all();

  return { saved, current: currentSession(saved) };
}
