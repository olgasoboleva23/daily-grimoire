// Access SQLite collections and related tables in the same saved database.
import { database } from "./connection.js";
import { query } from "./query.js";
import { drizzle } from "drizzle-orm/sql-js";

const identifier = name => `"${name.replaceAll('"', '""')}"`;

function conditions({ where = {}, whereNot = {}, between, atMost, after } = {}) {
  const parts = [], values = [];

  for (const [fields, operator] of [[where, "IS"], [whereNot, "IS NOT"]])
    for (const [column, value] of Object.entries(fields)) {
      parts.push(`${identifier(column)} ${operator} ?`);
      values.push(value);
    }

  if (between) {
    const [column, from, to] = between;

    parts.push(`${identifier(column)} BETWEEN ? AND ?`);
    values.push(from, to);
  }

  for (const [bound, operator] of [[atMost, "<="], [after, ">"]])
    if (bound) {
      parts.push(`${identifier(bound[0])} ${operator} ?`);
      values.push(bound[1]);
    }

  return { sql: parts.join(" AND "), values };
}

function selectRows(db, table, options = {}) {
  const {
    columns, orderBy, distinct, limit, offset, groupBy, aggregates = [],
  } = options;
  const fields = (columns ?? []).map(identifier), params = [];

  for (const { fn, column, as, distinct, filter } of aggregates) {
    if (fn !== "count" && fn !== "max") throw new Error("Unsupported SQL aggregate");
    const condition = conditions(filter);
    const aggregate = `${fn}(${distinct ? "DISTINCT " : ""}${identifier(column)})`;
    const extra = condition.sql ? ` FILTER (WHERE ${condition.sql})` : "";

    fields.push(`${aggregate}${extra} AS ${identifier(as)}`);
    params.push(...condition.values);
  }

  const filter = conditions(options);
  let sql = `SELECT ${distinct ? "DISTINCT " : ""}${fields.join(", ") || "*"}
    FROM ${identifier(table)}`;

  if (filter.sql) sql += ` WHERE ${filter.sql}`;
  if (groupBy) sql += ` GROUP BY ${groupBy.map(identifier).join(", ")}`;
  if (orderBy) sql += ` ORDER BY ${orderBy.map(column => column.startsWith("-")
    ? `${identifier(column.slice(1))} DESC` : identifier(column)).join(", ")}`;
  if (limit !== undefined) {
    sql += " LIMIT ?";
    filter.values.push(limit);
  }

  if (offset !== undefined) {
    sql += " OFFSET ?";
    filter.values.push(offset);
  }

  return query(db, sql, [...params, ...filter.values]);
}

function insertRow(db, table, row, conflict = "") {
  const columns = Object.keys(row).map(identifier);
  const placeholders = columns.map(() => "?");

  db.run(`INSERT INTO ${identifier(table)} (${columns.join(", ")})
    VALUES (${placeholders.join(", ")}) ${conflict}`, Object.values(row));
  return db.getRowsModified();
}

function upsertRow(db, table, row, keys) {
  const fields = Object.keys(row).filter(key => !keys.includes(key)).map(identifier);
  const conflict = `ON CONFLICT (${keys.map(identifier).join(", ")})`;
  const action = fields.length ? `DO UPDATE SET ${fields.map(field =>
    `${field}=excluded.${field}`).join(", ")}` : "DO NOTHING";

  return insertRow(db, table, row, `${conflict} ${action}`);
}

function appendUniqueRow(db, table, where, values) {
  const row = { ...where, ...values };
  const columns = Object.keys(row).map(identifier);
  const placeholders = columns.map(() => "?");
  const filter = conditions({ where });

  db.run(`INSERT INTO ${identifier(table)} (${columns.join(", ")}, position)
    SELECT ${placeholders.join(", ")}, COALESCE(MAX(position) + 1, 0)
    FROM ${identifier(table)} WHERE ${filter.sql}
    ON CONFLICT (${columns.join(", ")}) DO NOTHING`, [...Object.values(row), ...filter.values]);
  return db.getRowsModified();
}

function updateRows(db, table, row, where, options) {
  const fields = Object.keys(row).map(column => `${identifier(column)}=?`);
  const filter = conditions({ ...options, where });

  if (!filter.sql) throw new Error("Updating rows requires a filter");
  db.run(`UPDATE ${identifier(table)} SET ${fields.join(", ")} WHERE ${filter.sql}`,
    [...Object.values(row), ...filter.values]);
  return db.getRowsModified();
}

function deleteRows(db, table, where, options) {
  const filter = conditions({ ...options, where });

  if (!filter.sql) throw new Error("Deleting rows requires a filter");
  db.run(`DELETE FROM ${identifier(table)} WHERE ${filter.sql}`, filter.values);
  return db.getRowsModified();
}

function incrementRows(db, table, column, amount, options) {
  const filter = conditions(options);
  const field = identifier(column);

  if (!filter.sql) throw new Error("Incrementing rows requires a filter");
  db.run(`UPDATE ${identifier(table)} SET ${field}=${field}+? WHERE ${filter.sql}`,
    [amount, ...filter.values]);
  return db.getRowsModified();
}

export class Collection {
  static #watchers = new Set();

  static watch({ scope, onChange, onClose }) {
    Collection.#watchers.add({ scope, onChange, onClose });
  }

  static publish(reader, scope) {
    for (const watcher of Collection.#watchers)
      if (!scope || watcher.scope === scope) watcher.onChange(reader);
  }

  static disconnect() {
    for (const watcher of Collection.#watchers) watcher.onClose?.();
  }

  static reader(db) {
    let orm;

    return { select: selectRows.bind(null, db), get orm() { return orm ??= drizzle(db); } };
  }

  static session(db) {
    return Object.assign(Collection.reader(db), {
      insert: (table, row) => insertRow(db, table, row),
      update: updateRows.bind(null, db),
      upsert: upsertRow.bind(null, db),
      appendUnique: appendUniqueRow.bind(null, db),
      deleteWhere: deleteRows.bind(null, db),
      increment: incrementRows.bind(null, db),
      lastInsertedId: () => query(db, "SELECT last_insert_rowid() AS id")[0].id,
    });
  }

  static read(read) {
    return database.read(db => read(Collection.reader(db)));
  }

  static write(scope, change) {
    return database.write(db => change(Collection.session(db)), scope);
  }
}
