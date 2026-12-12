// Merge task records, reorder siblings and move the areas changed by Settings.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { Task } from "../model/task.js";
import { TaskTables } from "../model/repository/taskTables.js";
import { areaOf } from "../contract/task.js";
import { records } from "../model/repository/tasks.js";

class TaskOperations extends RecordOperations {
  saveRecords = (patch, expected = null, tables = null) => {
    const edit = tables ? change => tables.editRecords(change) : this.repository.edit;

    return edit(all => {
      if (expected && Object.entries(expected).some(([id, rec]) =>
        !RecordOperations.matches(all[id], rec))) {
        this.say("task record changed, try again");
        return null;
      }

      const before = { ...all };

      for (const [id, p] of Object.entries(patch)) {
        if (p === null) delete all[id];
        else all[id] = { ...all[id], ...p };
      }

      for (const [id, p] of Object.entries(patch)) {
        const added = p?.subtasks?.filter(child => !before[id]?.subtasks?.includes(child));

        if (added?.length && (added.some(child => all[child]?.subtasks?.length)
          || Object.values(all).some(r => r.subtasks?.includes(id)))) {
          this.say("Для подзадачи нельзя создавать подзадачи");
          return null;
        }

        if (p?.subtasks?.some(child => !all[child] ||
          (all[child].archived && !before[id]?.subtasks?.includes(child)) ||
          Task.contains(child, id, key => all[key])) ||
          (p === null && Object.values(all).some(rec => rec.subtasks?.includes(id)))) {
          this.say("Проверьте подзадачи: связь изменилась или образует круг.");
          return null;
        }
      }

      return all;
    });
  };

  // Compare just the link. Concurrent edits to a task's other fields survive a save or rollback.
  changeGoalLinks = (changes, restore = false) => this.repository.edit(all => {
    for (const { id, from, to } of changes) {
      const record = all[id];
      const expected = restore ? to : from;

      if (!record || (record.goal ?? null) !== (expected ?? null)
        || (!restore && to && (record.archived || (record.goal && record.goal !== to)))) {
        this.say("Связь задачи изменилась. Откройте цель заново.");
        return null;
      }

      record.goal = restore ? from : to;
    }

    return all;
  });

  moveAreas = (reader, moves) => {
    if (!moves.size) return 0;
    const tables = new TaskTables(reader);
    let count = 0;

    for (const [id, record] of Object.entries(tables.allRecords())) {
      const to = moves.get(areaOf(record));

      if (!to) continue;
      tables.setRecord(id, { ...record, area: to });
      count++;
    }

    return count;
  };

  reorderTasks = (siblings, t, to, after) => {
    const target = siblings.indexOf(to);

    if (target < 0) return;
    siblings.splice(target + (after ? 1 : 0), 0, t);
    const order = siblings.map((item, position) => [item.id, { position }]);

    return this.saveRecords(Object.fromEntries(order));
  };
}

export const {
  changeGoalLinks, moveAreas, reorderTasks, saveRecords,
} = new TaskOperations(records);
