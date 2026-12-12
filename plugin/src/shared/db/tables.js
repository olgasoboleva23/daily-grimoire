// Generated from app/schema.sql by npm run db:generate.
/* eslint-disable max-len -- Generated expressions can exceed the line limit. */
/* eslint-disable padding-line-between-statements -- Formatted by esbuild. */
import { sqliteTable, primaryKey, text, integer, real } from "drizzle-orm/sqlite-core";
const dish_ingredient_alternatives = sqliteTable(
  "dish_ingredient_alternatives",
  {
    dish_id: text().notNull(),
    ingredient_position: integer().notNull(),
    alternative_position: integer().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.dish_id, table.ingredient_position, table.alternative_position], name: "dish_ingredient_alternatives_dish_id_ingredient_position_alternative_position_pk" })
  ]
);
const dish_ingredients = sqliteTable(
  "dish_ingredients",
  {
    dish_id: text().notNull(),
    position: integer().notNull(),
    product_id: text().notNull(),
    amount_value: real(),
    amount_to: real(),
    amount_text: text(),
    amount_unit: text(),
    amount_approximate: integer()
  },
  (table) => [
    primaryKey({ columns: [table.dish_id, table.position], name: "dish_ingredients_dish_id_position_pk" })
  ]
);
const dishes = sqliteTable("dishes", {
  id: text().primaryKey().notNull(),
  name: text().notNull(),
  type: text(),
  link: text(),
  is_archived: integer()
});
const food_days = sqliteTable("food_days", {
  date: text().primaryKey().notNull(),
  note: text().default("").notNull()
});
const food_meals = sqliteTable(
  "food_meals",
  {
    date: text().notNull(),
    position: integer().notNull(),
    product_id: text(),
    dish_id: text()
  },
  (table) => [
    primaryKey({ columns: [table.date, table.position], name: "food_meals_date_position_pk" })
  ]
);
const journal_entries = sqliteTable(
  "journal_entries",
  {
    journal_id: text().notNull(),
    date: text().notNull(),
    level: integer().notNull(),
    reasons: text().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.journal_id, table.date], name: "journal_entries_journal_id_date_pk" })
  ]
);
const journals = sqliteTable("journals", {
  id: text().primaryKey().notNull(),
  name: text().notNull(),
  reasons: text().notNull(),
  lag: real().notNull(),
  deleted: integer()
});
const product_marks = sqliteTable(
  "product_marks",
  {
    product_id: text().notNull(),
    position: integer().notNull(),
    mark: text().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.product_id, table.position], name: "product_marks_product_id_position_pk" })
  ]
);
const products = sqliteTable("products", {
  id: text().primaryKey().notNull(),
  name: text().notNull(),
  type: text().notNull(),
  is_archived: integer()
});
const shopping_list = sqliteTable("shopping_list", {
  id: integer().primaryKey(),
  product_id: text().notNull(),
  purchased_on: text()
});
const shopping_needs = sqliteTable(
  "shopping_needs",
  {
    list_id: integer().notNull(),
    position: integer().notNull(),
    dish: text().notNull(),
    amount: text().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.list_id, table.position], name: "shopping_needs_list_id_position_pk" })
  ]
);
const task_occurrences = sqliteTable("task_occurrences", {
  id: integer().primaryKey(),
  task_id: text(),
  parent: integer(),
  position: integer().notNull(),
  raw: text().notNull(),
  date: text(),
  status: text().notNull(),
  is_archived: integer().default(0).notNull()
});
const task_steps = sqliteTable(
  "task_steps",
  {
    task_id: text().notNull(),
    position: integer().notNull(),
    name: text().notNull(),
    sticker: text()
  },
  (table) => [
    primaryKey({ columns: [table.task_id, table.position], name: "task_steps_task_id_position_pk" })
  ]
);
const task_subtasks = sqliteTable(
  "task_subtasks",
  {
    task_id: text().notNull(),
    position: integer().notNull(),
    child_id: text().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.task_id, table.position], name: "task_subtasks_task_id_position_pk" })
  ]
);
const tasks = sqliteTable("tasks", {
  id: text().primaryKey().notNull(),
  name: text(),
  area: text(),
  difficulty: text(),
  daytime: text(),
  sticker: text(),
  goal: text(),
  position: integer(),
  pool: integer(),
  current_variant: text(),
  after_id: text(),
  composition_mode: text().default("subtasks").notNull(),
  variants: text().default("[]").notNull(),
  is_archived: integer().default(0).notNull()
});
const weight_measurements = sqliteTable("weight_measurements", {
  id: text().primaryKey().notNull(),
  date: text().notNull(),
  kg: real().notNull()
});
export {
  dish_ingredient_alternatives,
  dish_ingredients,
  dishes,
  food_days,
  food_meals,
  journal_entries,
  journals,
  product_marks,
  products,
  shopping_list,
  shopping_needs,
  task_occurrences,
  task_steps,
  task_subtasks,
  tasks,
  weight_measurements
};
/* eslint-enable max-len, padding-line-between-statements -- End generated code. */
