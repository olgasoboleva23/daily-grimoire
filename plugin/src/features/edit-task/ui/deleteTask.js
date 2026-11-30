// Report a confirmed deletion.
import { taskNotice } from "#/shared/ui/undoNotice.js";
import { deleteTaskLine } from "../scenario/deleteTask.js";

export async function deleteTask(t) {
  taskNotice("🗑", t.text, await deleteTaskLine(t));
}
