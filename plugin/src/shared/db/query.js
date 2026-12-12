export function query(db, sql, params = []) {
  const statement = db.prepare(sql);

  try {
    statement.bind(params);
    const rows = [];

    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally { statement.free(); }
}
