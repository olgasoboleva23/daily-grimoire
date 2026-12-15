// The selected day’s open and completed tasks, in the order shown on the Quests card.
import { useSettingsStore } from "#/shared/config/index.js";
import { pageDay, ymd } from "#/shared/lib/dates.js";
import { Task, useTaskStore } from "#/entities/task/index.js";

const settingsStore = useSettingsStore();
const taskStore = useTaskStore();

export async function loadQuests({ dv }) {
  const day = ymd(pageDay(dv)), order = settingsStore.areas.map(a => a.key);
  const rank = item => order.indexOf(item.task.area) >>> 0;   // unknown areas last
  const rows = (pick, done) => taskStore.occurrences.filter(pick)
    .sort((a, b) => Task.daytimeRank(a.task.daytime) - Task.daytimeRank(b.task.daytime)
      || rank(a) - rank(b) || a.text.localeCompare(b.text))
    .map(t => ({
      key: t.sourceKey, t, done,
      label: Task.daytimeMark(t.task.daytime)
        + `${settingsStore.areaIcons[t.task.area] ?? ""} ${t.text}`.trim(),
    }));

  return {
    day,
    open: rows(k => k.isOpen && k.date === day, false),
    done: rows(k => k.isDone && k.doneOn === day, true),
  };
}
