// Delete a native task line or remove the item from the pool while keeping its record and history.
import { editTaskLine, setPool } from "#/entities/task/index.js";

export async function deleteTaskLine(t) {
  if (!t.isPool) return editTaskLine(t, () => null);
  await setPool(t.id, undefined);
  return () => setPool(t.id, true);
}
