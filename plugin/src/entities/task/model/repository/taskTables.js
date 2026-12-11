// The task definition is extensible (including Pool, variants and archive metadata). Each
// dated or undated occurrence has its own permanent key and a separate parent occurrence.
import { MASTER } from "#/shared/config/paths.js";
import { Task } from "../task.js";

function query(db, sql, params = []) {
  const statement = db.prepare(sql);
  try {
    statement.bind(params);
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally { statement.free(); }
}

export class TaskTables {
  constructor(db) { this.db = db; }

  #recordsBefore = new Map();
  #rowsBefore = new Map();

  record(id) {
    const row = query(this.db, "SELECT record FROM tasks WHERE id=?", [id])[0];
    return row && JSON.parse(row.record);
  }

  // An Undo records only the affected definitions and occurrences. External/project references
  // and later edits are rechecked in the same write that restores their previous values.
  undo(checkProject) {
    const records = [...this.#recordsBefore].map(([id, before]) => [id, before, this.record(id)]);
    const rows = [...this.#rowsBefore].map(([id, before]) => [id, before, this.row(id)]);
    const signature = row => row && [row.raw, row.parent];
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    return async tables => {
      const changed = new Map(records.map(([id, before]) => [id, before]));
      for (const [id, before, after] of records) {
        if (!same(tables.record(id), after)) return false;
        if (!before && (tables.referencedBy(id).some(owner =>
          !changed.has(owner) || changed.get(owner)?.subtasks?.includes(id))
          || checkProject && await checkProject(id)
          || tables.copies(id).some(row => !rows.some(([key]) => key === row.id)))) return false;
      }
      for (const [id, before, after] of rows) {
        if (before?.status === " " && tables.record(before.task_id)?.archived) return false;
        const current = tables.row(id);
        if (!same(signature(current), signature(after))) return false;
        if (current && tables.children(id).some(row => !rows.some(([key]) => key === row.id)))
          return false;
      }
      for (const [id] of rows) tables.db.run("DELETE FROM task_occurrences WHERE id=?", [id]);
      for (const [, before, after] of rows) {
        if (!before) continue;
        tables.insert(before.raw, before.parent, after ? after.position : before.position, before.id);
      }
      for (const [id, before] of records) tables.setRecord(id, before);
      return true;
    };
  }

  referencedBy(child) {
    return query(this.db, `SELECT DISTINCT tasks.id FROM tasks, json_each(record, '$.subtasks') AS link
      WHERE link.value=?`, [child]).map(row => row.id);
  }

  children(parent) {
    return query(this.db, "SELECT id FROM task_occurrences WHERE parent=?", [parent]);
  }

  static create(db) {
    db.run(`CREATE TABLE tasks (
      id TEXT PRIMARY KEY NOT NULL, record TEXT NOT NULL CHECK(json_valid(record) AND json_type(record)='object')
    );
    CREATE TABLE task_occurrences (
      id INTEGER PRIMARY KEY AUTOINCREMENT, task_id TEXT, parent INTEGER REFERENCES task_occurrences(id)
        DEFERRABLE INITIALLY DEFERRED, position INTEGER NOT NULL, raw TEXT NOT NULL,
      day TEXT, status TEXT NOT NULL
    );
    CREATE INDEX task_occurrences_task ON task_occurrences(task_id);
    CREATE INDEX task_occurrences_day ON task_occurrences(day);
    CREATE INDEX task_occurrences_parent ON task_occurrences(parent);
    CREATE INDEX task_occurrences_position ON task_occurrences(position);
    PRAGMA user_version=1;`);
  }

  validate() {
    if (this.db.exec("PRAGMA user_version")[0]?.values[0][0] !== 1)
      throw new Error("Unknown task database version");
  }

  allRecords() {
    return Object.fromEntries(query(this.db, "SELECT id, record FROM tasks")
      .map(({ id, record }) => [id, JSON.parse(record)]));
  }

  setRecord(id, record) {
    if (!this.#recordsBefore.has(id)) this.#recordsBefore.set(id, this.record(id));
    if (record === undefined || record === null) this.db.run("DELETE FROM tasks WHERE id=?", [id]);
    else this.db.run(`INSERT INTO tasks (id,record) VALUES (?,?)
      ON CONFLICT(id) DO UPDATE SET record=excluded.record`, [id, JSON.stringify(record)]);
  }

  editRecords(change) {
    const before = this.allRecords();
    const next = change(structuredClone(before));
    if (!next) return false;
    for (const id of new Set([...Object.keys(before), ...Object.keys(next)]))
      if (JSON.stringify(before[id]) !== JSON.stringify(next[id])) this.setRecord(id, next[id]);
    return true;
  }

  rows() { return query(this.db, "SELECT * FROM task_occurrences ORDER BY position,id"); }

  row(id) { return query(this.db, "SELECT * FROM task_occurrences WHERE id=?", [id])[0]; }

  insert(raw, parent, position, id = null) {
    const task = new Task(raw);
    this.db.run(`INSERT INTO task_occurrences(id, task_id, parent, position, raw, day, status)
      VALUES (?,?,?,?,?,?,?)`, [id, task.id, parent, position, raw, task.date, task.status]);
    const key = id ?? this.db.exec("SELECT last_insert_rowid()")[0].values[0][0];
    if (!this.#rowsBefore.has(key)) this.#rowsBefore.set(key, undefined);
    return key;
  }

  copies(id) {
    return query(this.db, "SELECT * FROM task_occurrences WHERE task_id=? ORDER BY position,id", [id]);
  }

  items(rows = this.rows()) {
    return rows.map(row => ({
      path: MASTER, line: row.id, dbId: row.id, parent: row.parent ?? undefined,
      occurrence: `occ:${row.id}`, raw: row.raw, status: row.status,
      text: row.raw.trimStart().replace(/^- \[.\] /, ""),
    }));
  }

  group(id) {
    const [root] = query(this.db, `WITH RECURSIVE ancestors(id,parent) AS (
      SELECT id,parent FROM task_occurrences WHERE id=?
      UNION SELECT o.id,o.parent FROM task_occurrences o JOIN ancestors a ON o.id=a.parent)
      SELECT id FROM ancestors WHERE parent IS NULL`, [id]);
    if (!root) return [];
    return this.descendants(root.id);
  }

  descendants(id) {
    return query(this.db, `WITH RECURSIVE family(id) AS (
      SELECT ? UNION SELECT o.id FROM task_occurrences o JOIN family f ON o.parent=f.id)
      SELECT o.* FROM task_occurrences o JOIN family f ON f.id=o.id ORDER BY o.position,o.id`, [id]);
  }

  // Keep row identities when Tasks edits one occurrence or produces its next repeat. Match
  // unchanged copies and dates first, so the completed Friday retains its own id.
  replace(before, lines) {
    const position = before[0]?.position ?? (
      query(this.db, "SELECT coalesce(min(position),0) AS first FROM task_occurrences")[0].first - lines.length
    );
    const reusable = new Set(before);
    const tasks = lines.map(raw => new Task(raw));
    const chosen = new Array(lines.length);
    for (const matches of [
      (row, task) => row.raw === task.line,
      (row, task) => row.task_id === task.id && row.day === task.date,
      (row, task) => row.task_id === task.id,
    ]) tasks.forEach((task, i) => {
      if (chosen[i]) return;
      const row = [...reusable].find(r => matches(r, task));
      if (row) { chosen[i] = row; reusable.delete(row); }
    });
    for (const row of before) {
      if (!this.#rowsBefore.has(row.id)) this.#rowsBefore.set(row.id, row);
      this.db.run("DELETE FROM task_occurrences WHERE id=?", [row.id]);
    }
    if (before.length && lines.length > before.length) this.db.run(
      "UPDATE task_occurrences SET position=position+? WHERE position>?",
      [lines.length - before.length, before.at(-1).position]);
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
