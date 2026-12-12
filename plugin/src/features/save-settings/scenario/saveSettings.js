// Convert and validate settings form values, save them and move tasks for checked area changes.
import { say } from "#/shared/ui/notice.js";
import { Collection } from "#/shared/db/collection.js";
import { moveAreas, taskStore } from "#/entities/task/index.js";
import {
  settingsStore, patchSettings, settingsAreas, settingsProblem, toConfig,
} from "#/shared/config/index.js";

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
  const saved = await Collection.write(scopes, reader => {
    const problem = settingsProblem(values, taskStore.records, settingsStore);

    if (problem) return say(`Settings not saved: ${problem}`);
    const patch = toConfig(values);
    const moved = moveAreas(reader, areaMoves(values, patch.areas));

    if (moved) scopes.push("tasks");
    patchSettings(reader, patch);
    return { moved };
  });

  if (saved) say(`Settings saved${saved.moved ? ` · ${saved.moved} tasks moved` : ""}`);
  return saved;
}
