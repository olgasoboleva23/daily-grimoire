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
import * as taskLine from "./taskLine.js";

const changed = () => say("task changed, try again");

function openCopies(text, id) {
  const lines = text.split("\n");
  const items = Task.itemsFrom(MASTER, text)
    .filter(item => item.status === " " && Task.of(item).id === id);

  return { items, lines: items.map(item => lines[item.line]) };
}

// Compare only this ID's open lines inside vault.process, preserving concurrent edits elsewhere.
async function replaceCopies(id, before, after) {
  let matched = false;

  await editMaster(text => {
    const copies = openCopies(text, id);

    if (!RecordOperations.matches(copies.lines, before)) return text;
    matched = true;
    if (!before.length) return after.length ? after.join("\n") + "\n" + text : text;
    const positions = new Map(copies.items.map((item, index) => [item.line, index]));

    return text.split("\n").flatMap((line, index) => {
      if (!positions.has(index)) return [line];
      return after.length ? [after[positions.get(index)]] : [];
    }).join("\n");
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
  const patch = { archived: copies.lines };

  if (!await saveTaskRecord(id, patch, record)) return false;
  if (!copies.lines.length) return true;
  const revert = () => saveTaskRecord(id, record ? { archived: undefined } : null,
    { ...record, ...patch });

  try {
    if (await replaceCopies(id, copies.lines, [])) return true;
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
  const next = parked.map((line, i) => taskLine.setDue(taskLine.pause(line), days[i]));

  if (!parked.length && days[0])
    next.push(taskLine.setDue(taskLine.create(id, todayYmd()), days[0]));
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
