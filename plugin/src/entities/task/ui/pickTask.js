// "New task", first step: search every task done or planned before (by area, the most done first)
// or type a new one.
import { Search } from "#/shared/ui/Search/index.ts";
import { settingsStore } from "#/shared/config/index.js";
import { dm } from "#/shared/lib/dates.js";
import { byName, findChoices } from "#/shared/lib/find.js";
import { taskChoices } from "./taskChoices.js";
import { taskStore } from "../model/store/task.js";
import { app } from "#/shared/host/index.js";

export const taskName = id => taskStore.records.get(id)?.name || id;

export async function pickExistingTask(accept, unavailable = () => "") {
  const choices = [...taskStore.records]
    .filter(([id, task]) => !task.archived && accept(id))
    .map(([id]) => ({ id, name: taskName(id), reason: unavailable(id) }))
    .sort(byName);
  const picked = await Search.pick(app, "Найти задачу по названию…",
    q => findChoices(choices, q).filter(c => !c.isNew),
    (item, el) => {
      el.createSpan({ text: item.name });
      if (item.reason) el.createDiv({ cls: "ui-search__note", text: item.reason });
    }, item => !!item.reason);

  return picked?.id ?? null;
}

export function pickTask() {
  const choices = taskChoices(
    taskStore.tasks, taskStore.records, settingsStore.areas.map(a => a.key),
  );

  return Search.pickGrouped(app, "Find a past task or type a new one…",
    q => findChoices(choices, q), {
      groupOf: c => c.area,
      label: area => area
        ? `${settingsStore.areaIcons[area] ?? "✦"} ${settingsStore.areaMap[area] ?? area}`
        : "✦ other",
      note: c => c.done ? `×${c.done} · ${dm(c.last)}` : "not done yet",
    });
}
