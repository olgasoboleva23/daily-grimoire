// Exercise storage rules directly, including callers outside the editor contracts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { database } from "#/shared/db/connection.js";
import { testDatabase } from "./stubs/database.mjs";

const write = sql => database.write(db => {
  db.run(sql);
  return true;
});

test("tasks can share a child but cannot nest or cycle, even through later edits", async t => {
  await testDatabase(t);
  await write(`
    INSERT INTO tasks(name) VALUES ('Home'), ('Work'), ('Clean'), ('Shop');
    INSERT INTO task_subtasks(task_id,position,child_id) VALUES (1,0,3),(2,0,3);
  `);
  await assert.rejects(write("INSERT INTO task_subtasks(task_id,position,child_id) VALUES (3,0,4)"),
    /subtasks cannot contain subtasks/);
  await assert.rejects(write("UPDATE task_subtasks SET child_id=2 WHERE task_id=1"),
    /subtasks cannot contain subtasks/);
  await write("UPDATE task_subtasks SET child_id=4 WHERE task_id=1");
  await assert.rejects(write(`
    INSERT INTO task_occurrences(id,task_id,parent,position,date) VALUES
      (1,1,2,1,'2026-12-16'), (2,2,1,2,'2026-12-16');
  `), /circular occurrence/);
  await write(`
    INSERT INTO task_occurrences(id,task_id,parent,position,date) VALUES
      (1,1,NULL,1,'2026-12-16'), (2,2,1,2,'2026-12-16'), (3,3,2,3,'2026-12-16');
  `);
  await assert.rejects(write("UPDATE task_occurrences SET parent=3 WHERE id=1"), /circular occurrence/);
});

test("task occurrences accept only known times and non-negative group positions", async t => {
  await testDatabase(t);
  await write(`
    INSERT INTO tasks(name,daytime) VALUES ('Training','morning');
    INSERT INTO task_occurrences(task_id,position,date) VALUES (1,0,'2026-12-16');
    UPDATE task_occurrences SET daytime='day', day_position=0;
  `);
  await assert.rejects(write("UPDATE task_occurrences SET daytime='noon'"), /CHECK/);
  await assert.rejects(write("UPDATE task_occurrences SET day_position=-1"), /CHECK/);
});

test("the chosen variant and goal schedule must agree with the stored options", async t => {
  await testDatabase(t);
  await write(`
    INSERT INTO tasks(name,variants,current_variant) VALUES ('Gym','["A","B"]','B');
    INSERT INTO goals(name,key,task_id,position,days,remind) VALUES ('Gym','gym',1,0,'[1,7]','23:59');
  `);
  await assert.rejects(write(`UPDATE tasks SET variants='["A"]'`), /current variant/);
  await write(`UPDATE tasks SET variants='["A"]', current_variant='A'`);
  await assert.rejects(write("UPDATE goals SET days='[0]'"), /weekdays/);
  await assert.rejects(write("UPDATE goals SET per_week=2"), /CHECK/);
  await write("UPDATE goals SET days=NULL, per_week=2");
  await assert.rejects(write("UPDATE goals SET remind='24:00'"), /CHECK/);
});

test("ingredient replacements belong to one main ingredient in the same recipe", async t => {
  await testDatabase(t);
  await write(`
    INSERT INTO products(name,type) VALUES ('Milk','food');
    INSERT INTO dishes(name) VALUES ('Tea'),('Coffee');
    INSERT INTO dish_ingredients(dish_id,product_id) VALUES (1,1),(1,1),(1,1),(2,1);
    INSERT INTO dish_ingredient_alternatives(ingredient_id,alternative_id) VALUES (1,2);
  `);
  const add = (a, b) => write(`INSERT INTO dish_ingredient_alternatives(ingredient_id,alternative_id)
    VALUES (${a},${b})`);
  await assert.rejects(add(2, 3), /main ingredient/);
  await assert.rejects(add(3, 2), /UNIQUE/);
  await assert.rejects(add(3, 4), /same dish/);
  await assert.rejects(write("UPDATE dish_ingredient_alternatives SET alternative_id=4"), /same dish/);
  await assert.rejects(write("UPDATE dish_ingredients SET dish_id=2 WHERE id=2"), /unlink/);
  await add(1, 3);
});

test("one open purchase per product, with repeated purchases allowed in its history", async t => {
  await testDatabase(t);
  await write("INSERT INTO products(name,type) VALUES ('Milk','food')");
  const add = () => write("INSERT INTO shopping_list(product_id) VALUES (1)");
  await add();
  await assert.rejects(add(), /UNIQUE/);
  await assert.rejects(write("UPDATE shopping_list SET purchased_on='2026-02-29'"), /CHECK/);
  await write("UPDATE shopping_list SET purchased_on='2026-02-28'");
  await add();
  await assert.rejects(write("UPDATE shopping_list SET purchased_on=NULL WHERE id=1"), /UNIQUE/);
  await write("UPDATE shopping_list SET purchased_on='2026-02-28'");
  await add();
});
