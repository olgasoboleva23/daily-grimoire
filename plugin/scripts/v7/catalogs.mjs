// Run before migrating tasks. The task converter resolves goal_id from the same key.
export function migrateGoalsShopCycle({ source, db, idFor }) {
  const goal = db.prepare(`INSERT INTO goals
    (id,key,position,is_deleted,name,days,per_week,min,plan,remind)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);
  let position = 0;
  for (const row of source.prepare("SELECT * FROM goals ORDER BY rowid").iterate()) {
    goal.run(idFor("goals", row.id), row.id, position++, 0, row.name, row.days,
      row.per_week, row.min, row.plan, row.remind);
  }
  for (const { key } of source.prepare(`SELECT DISTINCT t.goal AS key FROM tasks t
    LEFT JOIN goals g ON g.id=t.goal WHERE t.goal IS NOT NULL AND g.id IS NULL`).iterate()) {
    goal.run(idFor("goals", key), key, position++, 1, key, null, null, null, null, null);
  }

  // No references to these legacy IDs are persisted. Allocate IDs in display order.
  for (const [table, columns] of [["cycle_boundaries", ["kind", "date"]],
    ["rewards", ["name", "cost"]], ["reward_purchases", ["name", "price", "date"]]]) {
    const fields = columns.join(",");
    const insert = db.prepare(`INSERT INTO ${table}(${fields}) VALUES (${columns.map(() => "?").join(",")})`);
    for (const row of source.prepare(`SELECT ${fields} FROM ${table} ORDER BY rowid`).raw().iterate()) insert.run(...row);
  }
}
