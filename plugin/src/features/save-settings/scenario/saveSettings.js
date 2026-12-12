import { t } from "#/shared/i18n/index.js";
// Convert and validate settings form values, save them and move tasks for checked area changes.
import { say } from "#/shared/ui/notice.js";
import { moveAreas, useTaskStore } from "#/entities/task/index.js";
import {
  useSettingsStore, Setting, patchConfig, settingsAreas, settingsProblem, toConfig,
} from "#/shared/config/index.js";

const taskStore = useTaskStore();
const settingsStore = useSettingsStore();

// Area keys that changed with ☑ Apply, from their old keys to the new ones.
export const areaMoves = (v, areas = settingsAreas(v.areas)) => {
  const moves = new Map();

  v.areas.forEach(({ apply, was }, index) => {
    if (apply && was && was !== areas[index].key) moves.set(was, areas[index].key);
  });
  return moves;
};

export async function saveSettings(values) {
  const scopes = ["settings"];
  const saved = await Setting.transaction(() => {
    const problem = settingsProblem(values, taskStore.records, settingsStore);

    if (problem) return say(t("app.settings.invalid", { problem }));
    const patch = toConfig(values);
    const moved = moveAreas(areaMoves(values, patch.areas));

    if (moved) scopes.push("tasks");
    patchConfig(patch);
    return { moved };
  }, scopes);

  if (saved) say(saved.moved ? t("app.settings.moved", { count: saved.moved })
    : t("app.settings.saved"));
  return saved;
}
