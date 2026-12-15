import { t } from "#/shared/i18n/index.js";
import { Platform } from "obsidian";
import { watch } from "vue";
import { useNewDay } from "#/shared/lib/use.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { useGoalStore } from "#/entities/goal/index.js";
import { DailyNotificationSchedule } from "./model/dailyNotificationSchedule.js";
import { useTaskStore } from "#/entities/task/index.js";

const taskStore = useTaskStore();

// by name at run time, desktop only: a require("electron") in main.js would stop the phone loading
// it
const ELECTRON = "electron";

// Desktop notifications: today's reminders (goals.js reminders(): a goal task at its remind time, a
// task with "HH:MM" 30 minutes before) and a morning summary once a day. Rescheduled when tasks or
// goals change and on a new day. A click brings the window up and runs open() (the calendar).
export function useNotify(plugin, open) {
  if (Platform.isMobile || typeof Notification === "undefined") return;
  const { app } = plugin;
  const goalStore = useGoalStore();
  let timers = [];
  const shown = [];   // a reference to each notification, or Electron may drop its click
  const clear = () => { timers.forEach(t => window.clearTimeout(t)); timers = []; };

  plugin.register(clear);

  const notify = (title, body) => {
    const n = new Notification(title, { body, silent: false });
    shown.push(n); shown.splice(0, shown.length - 10);
    n.onclick = () => {
      const w = window.require(ELECTRON).remote.getCurrentWindow();

      if (w.isMinimized()) w.restore();
      w.show(); w.focus(); open();
    };
  };

  const schedule = daily => {
    clear();
    const d = daily.today;

    for (const r of daily.reminders) {
      const ms = window.moment(`${d} ${r.at}`, "YYYY-MM-DD HH:mm").diff(window.moment());

      if (ms > 0) timers.push(window.setTimeout(() => notify(r.title, r.body), ms));
    }
  };

  // once a day per device
  const summary = daily => {
    const d = daily.today;

    if (app.loadLocalStorage("ui-notify-summary") === d) return;
    app.saveLocalStorage("ui-notify-summary", d);
    const { due, overdue } = daily.dayCounts;

    notify(
      t("app.notify.today", due),
      overdue ? t("app.notify.overdue", { overdue }) : t("app.notify.none"),
    );
  };

  const refresh = () => {
    if (!taskStore.ready) return;
    const daily = new DailyNotificationSchedule(
      taskStore.occurrences, todayYmd(), (goalStore.goals ?? []),
    );

    summary(daily);
    schedule(daily);
  };

  const sources = [() => taskStore.ready, () => taskStore.occurrences, () => goalStore.goals];
  plugin.register(watch(sources, refresh, { immediate: true }));
  useNewDay(plugin, refresh);
}
