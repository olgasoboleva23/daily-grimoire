// Park every open copy in tasks.json. Completed and skipped lines stay in Master.md.
import { MASTER } from "#/shared/config/index.js";
import { isDate, todayYmd } from "#/shared/lib/dates.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { say } from "#/shared/ui/notice.js";
import { Task } from "../model/task.js";
import { editMaster, masterText } from "../model/repository/master.js";
import { recordsFromDisk } from "../model/repository/tasks.js";
import { writeTask } from "./changeTaskLine.js";
import { saveTaskRecord } from "./task.js";
import { withSubtasks } from "../model/taskGroup.js";
import * as taskLine from "../model/taskLine.js";

const changed = () => say("task changed, try again");

function openCopies(text, id) {
  const lines = text.split("\n");
  const parsed = Task.itemsFrom(MASTER, text);
  const items = parsed.filter(item => item.status === " " && Task.of(item).id === id);
  const byLine = new Map(parsed.map(item => [item.line, item]));
  const blocks = items.map(item => {
    const inside = new Set([item.line]);

    for (let pos = item.line + 1; inside.has(byLine.get(pos)?.parent); pos++) inside.add(pos);
    return [...inside].map(pos => lines[pos]).join("\n");
  });

  return { items, lines: blocks };
}

// Compare only this ID's open lines inside vault.process, preserving concurrent edits elsewhere.
async function replaceCopies(id, before, after, keepHistory = false) {
  let matched = false;

  await editMaster(text => {
    const copies = openCopies(text, id);

    if (!RecordOperations.matches(copies.lines, before)) return text;
    matched = true;
    if (!before.length) return after.length ? after.join("\n") + "\n" + text : text;
    const lines = text.split("\n");

    for (let i = copies.items.length - 1; i >= 0; i--) {
      const block = copies.lines[i].split("\n");
      const history = keepHistory
        ? block.filter(l => !new Task(l).isOpen).map(l => l.trimStart()) : [];
      lines.splice(copies.items[i].line, block.length, ...(after[i] ? [after[i]] : []), ...history);
    }

    return lines.join("\n");
  });
  return matched;
}

export const archiveTask = t => writeTask(async () => {
  const { id } = t;
  const all = await recordsFromDisk();

  if (!all) return false;
  const record = all[id];

  if (!id || record?.archived || !RecordOperations.matches(record, t.rec ?? undefined))
    return changed();
  const copies = openCopies(await masterText(), id);

  if (t.isPool ? !record?.pool : !copies.items.some(item =>
    t.src.path === MASTER && item.line === t.src.line && Task.of(item).line === t.line))
    return changed();
  // Save the native lines first, so an interrupted archive always retains them.
  const patch = { archived: copies.lines.map(block => {
    const lines = block.split("\n");
    const indent = lines[0].length - lines[0].trimStart().length;

    return lines.filter(l => new Task(l).isOpen).map(l => l.slice(indent)).join("\n");
  }) };

  if (!await saveTaskRecord(id, patch, record)) return false;
  if (!copies.lines.length) return true;
  const revert = () => saveTaskRecord(id, record ? { archived: undefined } : null,
    { ...record, ...patch });

  try {
    if (await replaceCopies(id, copies.lines, [], true)) return true;
  } catch (error) {
    await revert();
    throw error;
  }

  await revert();
  return changed();
});

export const restoreTask = (t, when) => writeTask(async () => {
  const { id } = t;
  const all = await recordsFromDisk();

  if (!all) return false;
  const record = all[id];

  if (!t.isArchived || !RecordOperations.matches(record, t.rec)) return changed();
  const parked = record.archived, count = parked.length || 1;
  const days = Array.isArray(when) ? when : when === null ? Array(count).fill(null) : [when];

  if (days.length !== count || days.some(day => day !== null && !isDate(day)))
    return say("Choose a day or leave each copy without a date");
  const next = parked.map((block, i) => block.split("\n")
    .map(line => taskLine.setDue(taskLine.pause(line), days[i])).join("\n"));

  if (!parked.length && days[0])
    next.push(withSubtasks(taskLine.setDue(taskLine.create(id, todayYmd()), days[0]), all));
  const before = openCopies(await masterText(), id).lines;

  // A previous interrupted write can leave the original or the already restored copies on disk.
  if (before.length && !RecordOperations.matches(before, parked) &&
    !RecordOperations.matches(before, next)) return changed();
  const needsWrite = !RecordOperations.matches(before, next);

  if (needsWrite && !await replaceCopies(id, before, next)) return changed();
  const revert = () => needsWrite && replaceCopies(id, next, before);

  try {
    if (await saveTaskRecord(id, { archived: undefined }, record)) return true;
  } catch (error) {
    await revert();
    throw error;
  }

  await revert();
  return false;
});
