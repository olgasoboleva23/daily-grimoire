// "New task", first step: search every task done or planned before (by area, the most done first)
// or type a new one.
import { t as tr } from "#/shared/i18n/index.js";
import { Search } from "#/shared/ui/Search/index.ts";
import { useSettingsStore } from "#/shared/config/index.js";
import { dm } from "#/shared/lib/dates.js";
import { byName, findChoices } from "#/shared/lib/find.js";
import { taskChoices } from "./taskChoices.js";
import { useTaskStore } from "../model/store/task.js";
import { app } from "#/shared/host/index.js";

const settingsStore = useSettingsStore();
const taskStore = useTaskStore();

export const taskName = id => taskStore.records.get(id)?.name || String(id);

export async function pickExistingTask(accept, unavailable = () => "", create = null) {
  const records = [...taskStore.records].filter(([, task]) => !task.archived);
  const names = new Set(records.map(([id]) => taskName(id).toLowerCase()));
  const choices = records
    .filter(([id]) => accept(id))
    .map(([id]) => ({ id, name: taskName(id), reason: unavailable(id) }))
    .sort(byName);
  const hint = create ? tr("planning.tasks.findOrCreateSubtask") : tr("planning.tasks.findTask");
  const available = c => !c.isNew || (create && !names.has(c.name.toLowerCase()));
  const picked = await Search.pick(app, hint, q => findChoices(choices, q).filter(available),
    (item, el) => {
      el.createSpan({
        text: item.isNew ? tr("planning.tasks.createNamed", { name: item.name }) : item.name,
      });
      if (item.reason) el.createDiv({ cls: "ui-search__note", text: item.reason });
    }, item => !!item.reason);

  return picked?.isNew ? create(picked.name) : picked?.id ?? null;
}

export function pickTask(project = null) {
  const choices = taskChoices(
    taskStore.occurrences, taskStore.records, settingsStore.areas.map(a => a.key),
  );

  return Search.pickGrouped(app, tr("planning.tasks.findPastTask"),
    q => findChoices(choices, q, { allowSameName: !!project }), {
      groupOf: c => c.area,
      label: area => area
        ? `${settingsStore.areaIcons[area] ?? "✦"} ${settingsStore.areaMap[area] ?? area}`
        : tr("planning.tasks.searchOther"),
      note: c => c.done ? `×${c.done} · ${dm(c.last)}` : tr("planning.tasks.notDoneYet"),
      title: project ? c => {
        if (c.isNew)
          return tr("planning.tasks.createInProject", { name: c.name, project: project.name });
        const names = project.taskProjects.get(c.id);

        return names?.length ? `${c.name} · ${names.join(", ")}` : c.name;
      } : undefined,
    });
}
