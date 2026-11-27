// Convert and validate settings form values, save them and move tasks for checked area changes.
import { say } from "#/shared/ui/notice.js";
import { moveAreas, restoreAreas, taskStore } from "#/entities/task/index.js";
import {
  settingsStore, saveConfig, settingsAreas, settingsProblem, toConfig, writeSettings,
} from "#/shared/config/index.js";

// Area keys that changed with ☑ Apply, from their old keys to the new ones.
export const areaMoves = (v, areas = settingsAreas(v.areas)) => {
  const moves = new Map();

  v.areas.forEach(({ apply, was }, index) => {
    if (apply && was && was !== areas[index].key) moves.set(was, areas[index].key);
  });
  return moves;
};

export function saveSettings(values) {
  return writeSettings(async () => {
    const problem = settingsProblem(values, taskStore.records, settingsStore);

    if (problem) return say(`Settings not saved: ${problem}`);
    const json = toConfig(values), areas = areaMoves(values, json.areas);
    const moved = await moveAreas(areas);

    try {
      await saveConfig(json);
    } catch (error) {
      try {
        if (moved.size) await restoreAreas(moved);
      } catch (restoreError) {
        throw new AggregateError([error, restoreError], "Could not save settings or restore areas");
      }

      throw error;
    }

    say(`Settings saved${moved.size ? ` · ${moved.size} tasks moved` : ""}`);
    return { moved: moved.size };
  });
}
