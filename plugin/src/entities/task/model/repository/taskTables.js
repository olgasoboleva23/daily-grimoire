// Each dated or undated occurrence keeps its own key and parent occurrence.
import { MASTER } from "#/shared/config/paths.js";
import { archivedOccurrences, readTaskRecords, writeTaskRecord } from "./taskRecords.js";
import { Task } from "../task.js";

export class TaskTables {
  constructor(rows) { this.storage = rows; }

  #recordsBefore = new Map();
  #rowsBefore = new Map();

  record(id) { return id ? readTaskRecords(this.storage, id)[id] : undefined; }

  // An Undo records only the affected definitions and occurrences. External/project references
  // and later edits are rechecked in the same write that restores their previous values.
  undo(checkProject) {
    const records = [...this.#recordsBefore].map(([id, before]) => [id, before, this.record(id)]);
    const rows = [...this.#rowsBefore].map(([id, before]) => [id, before, this.row(id)]);
    const signature = row => row && [row.raw, row.parent, row.is_archived];
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    return async tables => {
      const changed = new Map(records.map(([id, before]) => [id, before]));

      for (const [id, before, after] of records) {
        if (!same(tables.record(id), after)) return false;
        if (!before && (tables.referencedBy(id).some(owner =>
          !changed.has(owner) || changed.get(owner)?.subtasks?.includes(id))
          || checkProject && await checkProject(id)
          || tables.copies(id, { includeArchived: true })
            .some(row => !rows.some(([key]) => key === row.id)))) return false;
      }

      for (const [id, before, after] of rows) {
        if (before?.status === " " && tables.record(before.task_id)?.archived) return false;
        const current = tables.row(id);

        if (!same(signature(current), signature(after))) return false;
        if (current && tables.children(id).some(row => !rows.some(([key]) => key === row.id)))
          return false;
      }

      for (const [id] of rows)
        tables.storage.deleteWhere("task_occurrences", { id });
      for (const [, before, after] of rows) {
        if (!before) continue;
        tables.insert(before.raw, before.parent, after?.position ?? before.position, before.id);
      }

      for (const [id, before] of records) tables.setRecord(id, before);
      return true;
    };
  }

  referencedBy(child) {
    return this.storage.select("task_subtasks", {
      columns: ["task_id"], where: { child_id: child },
    })
      .map(row => row.task_id);
  }

  children(parent) {
    return this.storage.select("task_occurrences", { columns: ["id"], where: { parent } });
  }

  allRecords() { return readTaskRecords(this.storage); }

  setRecord(id, record) {
    const before = this.record(id);

    if (!this.#recordsBefore.has(id)) this.#recordsBefore.set(id, before);
    writeTaskRecord(this.storage, id, record, before);
  }

  editRecords(change) {
    const before = this.allRecords();
    const next = change(structuredClone(before));

    if (!next) return false;
    for (const id of new Set([...Object.keys(before), ...Object.keys(next)]))
      if (JSON.stringify(before[id]) !== JSON.stringify(next[id])) this.setRecord(id, next[id]);
    return true;
  }

  rows() {
    return this.storage.select("task_occurrences", {
      where: { is_archived: 0 }, orderBy: ["position", "id"],
    });
  }

  row(id) { return this.storage.select("task_occurrences", { where: { id }, limit: 1 })[0]; }

  archivedCopies(id) { return archivedOccurrences(this.storage).get(id) ?? []; }

  insert(raw, parent, position, id = null) {
    const task = new Task(raw);

    this.storage.insert("task_occurrences", {
      id, task_id: task.id ?? null, parent, position, raw,
      date: task.date, status: task.status,
    });
    const key = id ?? this.storage.lastInsertedId();

    if (!this.#rowsBefore.has(key)) this.#rowsBefore.set(key, undefined);
    return key;
  }

  copies(id, { includeArchived = false } = {}) {
    return this.storage.select("task_occurrences", {
      where: includeArchived ? { task_id: id } : { task_id: id, is_archived: 0 },
      orderBy: ["position", "id"],
    });
  }

  updateOccurrence(row, { raw, parent, archived }) {
    const task = new Task(raw);

    this.storage.update("task_occurrences", {
      raw, parent, date: task.date, status: task.status, is_archived: Number(archived),
    }, { id: row.id });
  }

  items(rows = this.rows()) {
    return rows.map(row => ({
      path: MASTER, line: row.id, dbId: row.id, parent: row.parent ?? undefined,
      occurrence: `occ:${row.id}`, raw: row.raw, status: row.status,
      text: row.raw.trimStart().replace(/^- \[.\] /, ""),
    }));
  }

  group(id) {
    let root = this.row(id);
    const visited = new Set();

    if (root?.is_archived) return [];
    while (root?.parent != null) {
      if (visited.has(root.id)) return [];
      visited.add(root.id);
      root = this.row(root.parent);
    }

    return root ? this.descendants(root.id) : [];
  }

  descendants(id) {
    const family = [], pending = [id];
    const visited = new Set();

    while (pending.length) {
      const key = pending.pop();

      if (visited.has(key)) continue;
      visited.add(key);
      const row = this.row(key);

      if (!row) continue;
      family.push(row);
      for (const child of this.children(key)) pending.push(child.id);
    }

    return family.sort((a, b) => a.position - b.position || a.id - b.id);
  }

  // Keep row identities when Tasks edits one occurrence or produces its next repeat. Match
  // unchanged copies and dates first, so the completed Friday retains its own id.
  replace(before, lines) {
    const position = before[0]?.position ?? (
      (this.storage.select("task_occurrences", {
        columns: ["position"], orderBy: ["position"], limit: 1,
      })[0]?.position ?? 0) - lines.length
    );
    const reusable = new Set(before);
    const tasks = lines.map(raw => new Task(raw));
    const chosen = new Array(lines.length);

    for (const matches of [
      (row, task) => row.raw === task.line,
      (row, task) => row.task_id === task.id && row.date === task.date,
      (row, task) => row.task_id === task.id,
    ]) tasks.forEach((task, i) => {
      if (chosen[i]) return;
      const row = [...reusable].find(r => matches(r, task));

      if (row) { chosen[i] = row; reusable.delete(row); }
    });
    for (const row of before) {
      if (!this.#rowsBefore.has(row.id)) this.#rowsBefore.set(row.id, row);
      this.storage.deleteWhere("task_occurrences", { id: row.id });
    }

    if (before.length && lines.length > before.length)
      this.storage.increment("task_occurrences", "position", lines.length - before.length,
        { after: ["position", before.at(-1).position] });
    const parents = [], ids = [];

    for (const [i, raw] of lines.entries()) {
      const indent = raw.length - raw.trimStart().length;

      while (parents.length && parents.at(-1).indent >= indent) parents.pop();
      const id = this.insert(raw, parents.at(-1)?.id ?? null, position + i, chosen[i]?.id);
      parents.push({ id, indent }); ids.push(id);
    }

    return ids.map(id => this.row(id));
  }
}
