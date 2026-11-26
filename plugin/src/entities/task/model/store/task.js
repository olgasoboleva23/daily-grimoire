// Loaded task items from Master.md, their records, and the pool drawn from those records.
import { app } from "#/shared/host/index.js";
import { ref } from "vue";
import { TASK_RECORDS } from "#/shared/config/index.js";
import { lineOf } from "#/shared/lib/lineItem.js";
import { parseNote } from "#/shared/lib/noteLines.js";
import { Task } from "../task.js";
import { records, recordsFromDisk } from "../repository/tasks.js";

let items = [];

const refresh = () => {
  const recs = records.records;

  taskStore.tasks = items.filter(i => i.status !== null)
    .map(item => {
      const line = lineOf(item);

      return new Task(line, item, recs.get(Task.idOf(line)) ?? null);
    });
  taskStore.pool = [...recs].filter(([, r]) => r.pool)
    .map(([id, rec]) => Task.of({ id, pool: true, rec, path: TASK_RECORDS }));
  taskStore.version.value++;
};

export const taskStore = {
  tasks: [], pool: [], ready: false, version: ref(0),
  get records() { return records.records; },
  put(path, text) { items = parseNote(path, text); refresh(); },
  putRecords(json) {
    if (Object.values(json).includes(null)) throw new TypeError("a null record");
    records.load(json);
    refresh();
  },
  drop() { items = []; refresh(); },
  refresh,
};

// Keep the raw line and record as they were before either window opens.
export async function readTaskEdit(t) {
  const { id } = t;

  if (!id) return null;
  const all = await recordsFromDisk();

  if (!all) return null;
  const record = all[id];
  const task = new Task(t.line, t.src, record ?? t.rec);
  let line = null;

  if (!t.isPool) {
    const file = app.vault.getFileByPath(t.src.path);

    if (!file) return null;
    line = (await app.vault.cachedRead(file)).split("\n")[t.src.line];
    if (!line || !new Task(line).sameAs(task)) return null;
  }

  const preset = { ...task.picks, pool: !!record?.pool };

  if (t.isPool) preset.name = task.name;
  return { preset, variants: t.isPool || task.isOpen, record, line };
}
