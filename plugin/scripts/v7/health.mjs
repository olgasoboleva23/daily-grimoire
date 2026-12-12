// Both databases are better-sqlite3 connections. The caller owns the destination transaction.
export function migrateHealth({ source, db, idFor }) {
  const rows = table => source.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
  const insert = (table, values) => {
    const keys = Object.keys(values);
    return Number(db.prepare(`INSERT INTO ${table}(${keys.join(",")}) VALUES(${keys.map(() => "?").join(",")})`)
      .run(...Object.values(values)).lastInsertRowid);
  };

  for (const { id, ...course } of rows("medication_courses"))
    insert("medication_courses", { ...course, id: idFor("medication_courses", id) });
  for (const table of ["course_medicines", "course_marks", "course_day_notes"])
    for (const { course_id, ...row } of rows(table))
      insert(table, { ...row, course_id: idFor("medication_courses", course_id) });

  // Weight history breaks same-date ties by source insertion order.
  for (const { date, kg } of rows("weight_measurements"))
    insert("weight_measurements", { date, kg });
  function linkReasons(table, owner, encoded) {
    JSON.parse(encoded).forEach((label, position) => {
      db.prepare("INSERT INTO journal_reasons(label) VALUES(?) ON CONFLICT DO NOTHING").run(label);
      const reason = db.prepare("SELECT id FROM journal_reasons WHERE label=?").get(label);
      insert(table, { ...owner, reason_id: reason.id, position });
    });
  }
  for (const { id, reasons, deleted, ...values } of rows("journals")) {
    const journal_id = idFor("journals", id);
    insert("journals", { id: journal_id, ...values, is_deleted: deleted });
    linkReasons("journal_reason_options", { journal_id }, reasons);
  }
  for (const { journal_id: key, date, level, reasons } of rows("journal_entries")) {
    const entry_id = insert("journal_entries", { journal_id: idFor("journals", key), date, level });
    linkReasons("journal_entry_reasons", { entry_id }, reasons);
  }

  const days = new Map();
  for (const { date, note } of rows("food_days")) days.set(date, insert("food_days", { date, note }));
  for (const { date, position, product_id, dish_id } of rows("food_meals"))
    insert("food_meals", { food_day_id: days.get(date), position,
      product_id: product_id === null ? null : idFor("products", product_id),
      dish_id: dish_id === null ? null : idFor("dishes", dish_id) });

  const settings = source.prepare("SELECT training_task_id FROM food_settings WHERE id=1").get();
  const marks = settings ? rows("food_marks") : [
    { tag: "m1", name: "какао", icon: "🍫", position: 0 },
    { tag: "m2", name: "молоко", icon: "🥛", position: 1 },
    { tag: "m3", name: "безлактозное молоко", icon: "🥛↓", position: 2 },
  ];
  db.prepare("DELETE FROM food_marks").run();
  // A product names a tag. The last definition supplied its icon in the v6 catalog.
  const byTag = new Map(marks.filter(row => row.tag !== null).map(row => [row.tag, row]));
  for (const [tag, { position, icon, name }] of byTag)
    insert("food_marks", { id: idFor("food_marks", tag), position, icon, name });
  for (const { mark } of source.prepare("SELECT DISTINCT mark FROM product_marks ORDER BY rowid").all())
    if (!byTag.has(mark)) insert("food_marks", { id: idFor("food_marks", mark), position: null });

  // Allocate unreferenced IDs after all explicit IDs, retaining untagged and duplicate rows.
  for (const row of marks) {
    if (byTag.get(row.tag) === row) continue;
    const { position, icon, name } = row;
    insert("food_marks", { position, icon, name });
  }
  const task = settings?.training_task_id;
  db.prepare("UPDATE food_settings SET training_task_id=? WHERE id=1")
    .run(task == null ? null : idFor("tasks", task));
}
