// Run on a new v7 database before migrating dishes; both databases use better-sqlite3.
export function migrateSettings({ source, db, idFor }) {
  const getTypes = source.prepare("SELECT value FROM settings WHERE key='dishTypes'").get();
  const configured = getTypes && JSON.parse(getTypes.value);
  const defaults = db.prepare("SELECT key,name FROM dish_types ORDER BY position").all();
  const active = Array.isArray(configured) ? configured : defaults;
  const insertType = db.prepare("INSERT INTO dish_types(id,key,name,position,extra) VALUES(?,?,?,?,?)");
  const seen = new Set();
  db.exec("DELETE FROM dish_types");
  for (const [position, type] of active.entries()) {
    const { key, name, ...extra } = type;
    if (typeof key !== "string" || typeof name !== "string" || seen.has(key))
      throw new Error("Invalid or duplicate configured recipe type at position " + position);
    insertType.run(idFor("dish_types", key), key, name, position,
      Object.keys(extra).length ? JSON.stringify(extra) : null);
    seen.add(key);
  }
  for (const { type } of source.prepare("SELECT DISTINCT type FROM dishes WHERE type IS NOT NULL ORDER BY type").all()) {
    if (!seen.has(type)) insertType.run(idFor("dish_types", type), type, null, null, null);
  }
  for (const table of ["settings", "finance_rules", "pomodoro"]) {
    const insert = db.prepare("INSERT INTO " + table + "(key,value) VALUES(?,?)");
    for (const { key, value } of source.prepare("SELECT key,value FROM " + table + " ORDER BY rowid").all()) {
      if (table === "settings" && key === "dishTypes" && Array.isArray(configured)) continue;
      insert.run(key, value);
    }
  }
}
