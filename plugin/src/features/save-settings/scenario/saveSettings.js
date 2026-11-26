// Convert and validate settings form values, save them and move tasks for checked area changes.
import { say } from "#/shared/ui/notice.js";
import { moveAreas, restoreAreas } from "#/entities/task/index.js";
import { applyConfig, saveConfig, toConfig, writeSettings } from "#/shared/config/index.js";

// Area keys that changed with ☑ Apply, from their old keys to the new ones.
export const areaMoves = v =>
  new Map(v.areas.filter(a => a.apply && a.was && a.was !== a.key.trim())
    .map(a => [a.was, a.key.trim()]));

export function saveSettings(values) {
  const json = toConfig(values);
  const areas = areaMoves(values);

  return writeSettings(async () => {
    const moved = await moveAreas(areas);
    let merged;

    try {
      merged = await saveConfig(json);
    } catch (error) {
      try {
        if (moved.size) await restoreAreas(moved);
      } catch (restoreError) {
        throw new AggregateError([error, restoreError], "Could not save settings or restore areas");
      }

      throw error;
    }

    applyConfig(merged);

    say(`Settings saved${moved.size ? ` · ${moved.size} tasks moved` : ""}`);
    return { moved: moved.size };
  });
}
