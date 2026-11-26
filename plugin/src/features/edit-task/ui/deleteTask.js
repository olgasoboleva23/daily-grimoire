// Show Undo after deleting a task line or removing a pool item.
import { undoNotice } from "#/shared/ui/undoNotice.js";
import { deleteTaskLine } from "../scenario/deleteTask.js";

export async function deleteTask(t) {
  const undo = await deleteTaskLine(t);
  undoNotice("🗑", t.text, undo);
}
