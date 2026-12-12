import { t } from "#/shared/i18n/index.js";
// The other plugins' APIs the app uses (undefined while one is off)
import { app } from "./app.js";

export const dataview = () => app.plugins.plugins.dataview?.api;

export const tasksApi = () => app.plugins.plugins["obsidian-tasks-plugin"]?.apiV1;

export class TasksUnavailable extends Error {
  constructor() { super(t("app.status.enableTasks")); }
}

export function requireTasks(api = tasksApi()) {
  if (!api?.executeToggleTaskDoneCommand) throw new TasksUnavailable();
  return api;
}

// Dataview reads links relative to the widget's note. A dashboard supplies its selected date.
export function blockDv(sourcePath, day) {
  const api = dataview();

  return api && {
    pages: q => api.pages(q, sourcePath),
    page: p => api.page(p, sourcePath),
    current: () => {
      const page = api.page(sourcePath);

      return day ? { ...page, date: api.date(day) } : page;
    },
    date: d => api.date(d),
    api,
  };
}
