// Offline conversion. All plug-in reads and comparisons finish before the output is created.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import Sqlite from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { goals } from "#/entities/goal/model/repository/goals.js";
import { cycles } from "#/entities/cycle/model/repository/cycle.js";
import { rewards } from "#/entities/shop/model/repository/rewards.js";
import { purchases } from "#/entities/shop/model/repository/purchases.js";
import { courses } from "#/entities/course/model/repository/courses.js";
import { food } from "#/entities/food-log/model/repository/food.js";
import { readProjects, saveProjectRecord } from "#/entities/project/model/repository/projectRows.js";
import { readProjectNotes, saveProjectNote } from "#/pages/projects/model/repository/noteRows.js";
import { readPreferences, writePreferences } from "#/shared/db/preferences.js";
import { settings, pomodoro, finance_rules } from "#/shared/db/tables.js";
import { Task } from "#/entities/task/model/task.js";
import { archivedOccurrences } from "#/entities/task/model/repository/taskRecords.js";

const [directory, output] = process.argv.slice(2);
if (!directory || !output) throw new Error("Usage: migrate-v5.mjs <copied Data directory> <new database>");
const db = new Sqlite(":memory:");
const source = resolve(directory, "daily-grimoire.sqlite");
const old = new Sqlite(source, { readonly: true, fileMustExist: true });
const sql = path => readFileSync(new URL(path, import.meta.url), "utf8");
const orm = drizzle(db);
const json = path => JSON.parse(readFileSync(resolve(directory, path), "utf8"));
function equal(actual, expected, label) {
  // Logs should identify the failed comparison without printing personal records.
  try { assert.deepStrictEqual(actual, expected); }
  catch { throw new Error("Migration comparison failed for " + label); }
}
function checkIntegrity(database) {
  equal(database.pragma("integrity_check", { simple: true }), "ok", "integrity");
  equal(database.pragma("foreign_key_check"), [], "foreign keys");
}
function sameRows(table, before, after) {
  equal(db.prepare(after).raw().all(), old.prepare(before).raw().all(), table);
}

try {
  equal(old.pragma("user_version", { simple: true }), 5, "source version");
  checkIntegrity(old);
  db.exec(sql("../src/app/schema.sql"));
  db.prepare("ATTACH DATABASE ? AS old").run(source);
  const unsupported = [
    ...["tasks", "dishes", "weight_measurements"].map(table =>
      "SELECT 1 FROM " + table + " WHERE EXISTS (SELECT 1 FROM json_each(extra))"),
    "SELECT 1 FROM shopping_list WHERE id != 'l' || CAST(substr(id,2) AS INTEGER) OR unlisted_product_id IS NOT NULL",
    "SELECT 1 FROM food_meals WHERE unlisted_item IS NOT NULL",
    "SELECT 1 FROM dish_ingredient_alternatives WHERE product_id IS NULL",
    "SELECT 1 FROM task_archive a JOIN tasks t ON t.id=a.task_id WHERE NOT t.has_archived",
  ];
  for (const query of unsupported) {
    if (old.prepare(query).get()) throw new Error("Unrepresentable source rows: " + query);
  }
  db.transaction(() => {
    db.exec(sql("./migrate-v5.sql"));
    const archives = old.prepare("SELECT task_id,raw FROM task_archive ORDER BY task_id,position").all();
    const insert = db.prepare("INSERT INTO task_occurrences(task_id,parent,position,raw,date,status,is_archived) VALUES(?,?,?,?,?,?,1)");
    const expectedArchives = {};
    let position = 0;
    for (const { task_id, raw: block } of archives) {
      const parents = [];
      for (const raw of block.split("\n")) {
        const task = new Task(raw);
        const indent = raw.length - raw.trimStart().length;
        while (parents.length && parents.at(-1).indent >= indent) parents.pop();
        if (!parents.length) equal(task.id, task_id, "archive root");
        const { lastInsertRowid } = insert.run(task.id ?? null, parents.at(-1)?.id ?? null,
          position++, raw, task.date, task.status);
        parents.push({ indent, id: lastInsertRowid });
      }
      (expectedArchives[task_id] ??= []).push(block);
    }
    equal(Object.fromEntries([...archivedOccurrences(orm)].map(([id, groups]) =>
      [id, groups.map(rows => rows.map(row => row.raw).join("\n"))])), expectedArchives, "archive blocks");

    for (const [path, repository] of [
      ["goals.json", goals], ["Projects/projects.json", { read: readProjects, save: saveProjectRecord }],
      ["Projects/notes.json", { read: readProjectNotes, save: saveProjectNote }],
      ["Medication/courses.json", courses], ["cycle.json", cycles],
      ["rewards.json", rewards], ["purchases.json", purchases],
    ]) {
      const records = json(path);
      for (const [id, record] of Object.entries(records)) repository.save(orm, id, record);
      equal(repository.read(orm), records, path);
    }
    const preferences = json("Food/food.json");
    food.save(orm, preferences);
    equal(food.read(orm), preferences, "Food/food.json");
    for (const [path, table] of [["config.json", settings], ["pomodoro.json", pomodoro], ["Finance/rules.json", finance_rules]]) {
      const values = json(path);
      writePreferences({ orm }, table, values);
      equal(readPreferences({ orm }, table), values, path);
    }
    const amount = "product_id,amount_value,amount_to,amount_unit,amount_text,amount_approximate";
    sameRows("recipe alternatives",
      "SELECT dish_id,ingredient_position," + amount + " FROM dish_ingredient_alternatives ORDER BY dish_id,ingredient_position,position",
      "SELECT a.dish_id,a.ingredient_position," + amount + " FROM dish_ingredient_alternatives a JOIN dish_ingredients i ON i.dish_id=a.dish_id AND i.position=a.alternative_position ORDER BY a.dish_id,a.ingredient_position,a.alternative_position");
    sameRows("recipe ingredients", "SELECT dish_id,position," + amount + " FROM dish_ingredients ORDER BY dish_id,position",
      "SELECT dish_id,position," + amount + " FROM dish_ingredients i WHERE NOT EXISTS (SELECT 1 FROM dish_ingredient_alternatives a WHERE a.dish_id=i.dish_id AND a.alternative_position=i.position) ORDER BY dish_id,position");
    sameRows("variants", "SELECT task_id,name FROM task_variants ORDER BY task_id,position",
      "SELECT t.id,j.value FROM tasks t,json_each(t.variants) j ORDER BY t.id,j.key");
    sameRows("occurrences", "SELECT * FROM task_occurrences ORDER BY id",
      "SELECT id,task_id,parent,position,raw,date,status FROM task_occurrences WHERE is_archived=0 ORDER BY id");
    sameRows("shopping", "SELECT id,product_id,done FROM shopping_list ORDER BY id",
      "SELECT 'l'||id AS old_id,product_id,purchased_on FROM shopping_list ORDER BY old_id");
    sameRows("needs", "SELECT * FROM shopping_needs ORDER BY list_id,position",
      "SELECT 'l'||list_id AS old_id,position,dish,amount FROM shopping_needs ORDER BY old_id,position");
    for (const [table, before, after] of [
      ["tasks", "id,name,area,difficulty,daytime,sticker,goal,sort_order,pool,current_variant,after_id,has_archived",
        "id,name,area,difficulty,daytime,sticker,goal,position,pool,current_variant,after_id,is_archived"],
      ["task_subtasks", "*", "task_id,position,child_id"], ["products", "id,name,type,deleted", "*"],
      ["product_marks", "*", "*"], ["dishes", "id,name,type,link,deleted", "*"],
      ["food_days", "*", "*"], ["food_meals", "day,position,product_id,dish_id", "*"],
      ["weight_measurements", "id,date,kg", "*"], ["journals", "*", "*"], ["journal_entries", "*", "*"],
    ]) sameRows(table, "SELECT " + before + " FROM " + table + " ORDER BY rowid",
      "SELECT " + after + " FROM " + table + " ORDER BY rowid");
    checkIntegrity(db);
  })();
  db.exec("DETACH DATABASE old");
  writeFileSync(output, db.serialize(), { flag: "wx", mode: 0o600 });
  console.log("Verified version 6 and all 11 JSON sources. Created", output);
} finally {
  db.close();
  old.close();
}
