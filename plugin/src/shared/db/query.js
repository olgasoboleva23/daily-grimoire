import { sql } from "drizzle-orm";

export function query(db, sql, params = []) {
  const statement = db.prepare(sql);

  try {
    statement.bind(params);
    const rows = [];

    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally { statement.free(); }
}

// Only IDs formed by the prefix and decimal digits contribute (e.g. w0004 counts as 4).
export function nextRecordId(orm, table, prefix) {
  const number = sql`cast(substr(${table.id}, ${prefix.length + 1}) as real)`;
  const { largest } = orm.select({ largest: sql`max(${number})` }).from(table)
    .where(sql`rtrim(${table.id}, '0123456789') = ${prefix}`).get();

  return `${prefix}${(largest ?? 0) + 1}`;
}
