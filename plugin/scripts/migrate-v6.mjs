// Convert a read-only v6 database. Publish a new file only after all checks pass.
import { readFileSync, writeFileSync } from "node:fs";
import SQLite from "better-sqlite3";
import { migrateHealth } from "./v7/health.mjs";
import { migrateProjects } from "./v7/projects.mjs";
import { migrateSettings } from "./v7/settings.mjs";
import { migrateGoalsShopCycle } from "./v7/catalogs.mjs";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: migrate-v6.mjs <v6 database> <new v7 database>");
const source = new SQLite(input, { readonly: true, fileMustExist: true });
const db = new SQLite(":memory:");

function check(database) {
  if (database.pragma("integrity_check", { simple: true }) !== "ok" ||
    database.pragma("foreign_key_check").length) throw new Error("Database integrity check failed");
}
const rows = table => source.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
function insert(table, values) {
  const keys = Object.keys(values);
  return db.prepare(`INSERT INTO ${table}(${keys}) VALUES(${keys.map(() => "?")})`)
    .run(...Object.values(values)).lastInsertRowid;
}

// Canonical legacy references preserve their numbers, even when only historical links remain.
const prefix = { tasks: "t", projects: "p", project_stages: "st", notes: "n", journals: "j",
  products: "m", dishes: "d", medication_courses: "c", food_marks: "m" };
const mapped = new Map();
const reserved = new Map();
function reserve(table, key) {
  const stem = prefix[table];
  if (!stem || typeof key !== "string" || !key.startsWith(stem)) return;
  const suffix = key.slice(stem.length);
  if (/^[1-9]\d*$/.test(suffix))
    reserved.set(table, Math.max(reserved.get(table) ?? 0, Number(suffix)));
}

function reserveHistoricalIds() {
  for (const table of Object.keys(prefix)) {
    const sourceTable = table === "notes" ? "project_notes" : table;
    const name = table === "food_marks" ? "tag" : "id";
    for (const [key] of source.prepare(`SELECT ${name} FROM ${sourceTable}`).raw().iterate()) reserve(table, key);
  }
  const kinds = { project: "projects", stage: "project_stages", task: "tasks" };
  for (const note of rows("project_notes")) {
    reserve(kinds[note.owner_kind], note.owner_id);
    reserve(kinds[note.target_kind], note.target_id);
  }
  for (const [table, column, target] of [["tasks", "after_id", "tasks"],
    ["project_stage_tasks", "task_id", "tasks"], ["food_settings", "training_task_id", "tasks"],
    ["product_marks", "mark", "food_marks"]]) {
    for (const [key] of source.prepare(`SELECT DISTINCT ${column} FROM ${table}`).raw().iterate()) reserve(target, key);
  }
}

function idFor(table, key) {
  if (key == null) return null;
  if (!mapped.has(table)) mapped.set(table, new Map());
  const ids = mapped.get(table);
  if (ids.has(key)) return ids.get(key);
  const stem = prefix[table];
  const suffix = stem && key.startsWith(stem) ? key.slice(stem.length) : "";
  let id;
  if (/^[1-9]\d*$/.test(suffix)) id = Number(suffix);
  else if (stem) {
    // Noncanonical legacy keys are distinct. Keep their allocated IDs above every canonical one.
    id = (reserved.get(table) ?? 0) + 1;
    reserved.set(table, id);
  } else id = ids.size + 1;
  if (!Number.isSafeInteger(id) || [...ids.values()].includes(id))
    throw new Error("Ambiguous legacy ID in " + table);
  ids.set(key, id);
  return id;
}
function migrateTasks() {
  for (const { id, goal, pool, after_id, ...fields } of rows("tasks"))
    insert("tasks", { id: idFor("tasks", id), ...fields, goal_id: idFor("goals", goal),
      is_pool: pool, after_id: idFor("tasks", after_id) });
  for (const { task_id, position, child_id } of rows("task_subtasks"))
    insert("task_subtasks", { task_id: idFor("tasks", task_id), position, child_id: idFor("tasks", child_id) });
  for (const { task_id, position, name, sticker } of rows("task_steps"))
    insert("task_steps", { task_id: idFor("tasks", task_id), position, name, sticker });
  for (const { task_id, raw, ...fields } of rows("task_occurrences")) {
    const id = idFor("tasks", task_id);
    // Only replace the known legacy token. Free text and native Tasks fields survive verbatim.
    const match = raw.match(/^(\s*- \[.\]\s+)(\S+)([\s\S]*)$/);
    if (task_id !== null && match?.[2] !== task_id)
      throw new Error("Stored task and native line disagree in occurrence " + fields.id);
    insert("task_occurrences", { ...fields, task_id: id, raw: id === null ? raw : match[1] + id + match[3] });
  }
}
function migrateRecipes() {
  for (const { id, ...fields } of rows("products"))
    insert("products", { id: idFor("products", id), ...fields });
  for (const { product_id, position, mark } of rows("product_marks"))
    insert("product_marks", { product_id: idFor("products", product_id), position, mark_id: idFor("food_marks", mark) });
  for (const { product_id, ...fields } of rows("shopping_list"))
    insert("shopping_list", { ...fields, product_id: idFor("products", product_id) });
  for (const row of rows("shopping_needs")) insert("shopping_needs", row);
  for (const { id, type, ...fields } of rows("dishes"))
    insert("dishes", { id: idFor("dishes", id), ...fields, dish_type_id: idFor("dish_types", type) });
  const ingredients = new Map();
  for (const { dish_id, product_id, position, amount_approximate, ...amount } of
    source.prepare("SELECT * FROM dish_ingredients ORDER BY dish_id,position").iterate()) {
    const id = insert("dish_ingredients", { dish_id: idFor("dishes", dish_id), product_id: idFor("products", product_id),
      ...amount, is_approximate: amount_approximate });
    if (!ingredients.has(dish_id)) ingredients.set(dish_id, new Map());
    ingredients.get(dish_id).set(position, id);
  }
  for (const { dish_id, ingredient_position, alternative_position } of rows("dish_ingredient_alternatives"))
    insert("dish_ingredient_alternatives", { ingredient_id: ingredients.get(dish_id).get(ingredient_position),
      alternative_id: ingredients.get(dish_id).get(alternative_position) });
}
try {
  source.exec("BEGIN");
  if (source.pragma("user_version", { simple: true }) !== 6) throw new Error("Expected a v6 database");
  check(source);
  db.exec(readFileSync(new URL("../src/app/schema.sql", import.meta.url), "utf8"));
  db.transaction(() => {
    db.pragma("defer_foreign_keys = ON");
    reserveHistoricalIds();
    const context = { source, db, idFor };
    migrateSettings(context);
    migrateGoalsShopCycle(context);
    migrateTasks();
    migrateProjects(context);
    migrateHealth(context);
    migrateRecipes();
    for (const [name, ids] of mapped) {
      const largest = Math.max(0, ...ids.values());
      const update = db.prepare("UPDATE sqlite_sequence SET seq=max(seq,?) WHERE name=?").run(largest, name);
      if (!update.changes) db.prepare("INSERT INTO sqlite_sequence(name,seq) VALUES(?,?)").run(name, largest);
    }
    for (const { name, seq } of source.prepare("SELECT name,seq FROM sqlite_sequence").all()) {
      if (name === "task_occurrences" || name === "shopping_list") {
        const result = db.prepare("UPDATE sqlite_sequence SET seq=max(seq,?) WHERE name=?").run(seq, name);
        if (!result.changes) db.prepare("INSERT INTO sqlite_sequence(name,seq) VALUES(?,?)").run(name, seq);
      }
    }
    check(db);
  })();
  writeFileSync(output, db.serialize(), { flag: "wx", mode: 0o600 });
} finally {
  db.close();
  source.close();
}
