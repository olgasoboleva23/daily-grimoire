// Archived handlers used by DayDropFan with the calendar's task lookup and placement action.
import { markRaw } from "vue";
import { dayFanLayout } from "./dayFan.js";
import { AudioEngine } from "#/shared/lib/sounds.js";
import { SOUNDS } from "#/shared/config/index.js";

const move = new AudioEngine(`${SOUNDS}/snd_scroll_menu.wav`);
const gem = new AudioEngine(`${SOUNDS}/snd_pickup_gem01.wav`);

export function clearDrag(view) {
  Object.assign(view.drag, { task: null, day: null, fan: null });
}

export function openWeekFan(view, key, trigger) {
  const task = view.task(key);
  if (!task) return;
  const fan = markRaw({ ...dayFanLayout(trigger), trigger });
  Object.assign(view.drag, { task, day: null, fan });
}

export function pickWeekDay(view, day, done) {
  const { fan, task } = view.drag;
  if (!fan || !task) return;
  fan.trigger.focus({ preventScroll: true });
  clearDrag(view);
  void (done ? gem : move).play({ gain: 0.25 });
  return view.actions.place(task, day, done);
}
