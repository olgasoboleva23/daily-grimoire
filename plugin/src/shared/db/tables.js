// Generated from app/schema.sql by npm run db:generate.
/* eslint-disable padding-line-between-statements -- Formatted by esbuild. */
import { sqliteTable, integer, text, real } from "drizzle-orm/sqlite-core";
const course_day_notes = sqliteTable("course_day_notes", {
  id: integer().primaryKey(),
  course_id: integer().notNull(),
  date: text().notNull(),
  note: text().notNull()
});
const course_marks = sqliteTable("course_marks", {
  id: integer().primaryKey(),
  course_id: integer().notNull(),
  date: text().notNull(),
  dose_key: text().notNull(),
  mark: text().notNull()
});
const course_medicines = sqliteTable("course_medicines", {
  id: integer().primaryKey(),
  course_id: integer().notNull(),
  position: integer().notNull(),
  name: text().notNull(),
  code: text(),
  dose: text(),
  meal: text(),
  times: text({ mode: "json" }),
  ranges: text({ mode: "json" })
});
const cycle_boundaries = sqliteTable("cycle_boundaries", {
  id: integer().primaryKey(),
  kind: text().notNull(),
  date: text().notNull()
});
const dish_ingredient_alternatives = sqliteTable("dish_ingredient_alternatives", {
  id: integer().primaryKey(),
  ingredient_id: integer().notNull(),
  alternative_id: integer().notNull()
});
const dish_ingredients = sqliteTable("dish_ingredients", {
  id: integer().primaryKey(),
  dish_id: integer().notNull(),
  product_id: integer().notNull(),
  amount_value: real(),
  amount_to: real(),
  amount_text: text(),
  amount_unit: text(),
  is_approximate: integer({ mode: "boolean" })
});
const dish_types = sqliteTable("dish_types", {
  id: integer().primaryKey(),
  key: text().notNull(),
  name: text(),
  position: integer(),
  extra: text({ mode: "json" })
});
const dishes = sqliteTable("dishes", {
  id: integer().primaryKey(),
  name: text().notNull(),
  dish_type_id: integer(),
  link: text(),
  is_archived: integer({ mode: "boolean" })
});
const finance_rules = sqliteTable("finance_rules", {
  id: integer().primaryKey(),
  key: text().notNull(),
  value: text({ mode: "json" }).notNull()
});
const food_days = sqliteTable("food_days", {
  id: integer().primaryKey(),
  date: text().notNull(),
  note: text().default("").notNull()
});
const food_marks = sqliteTable("food_marks", {
  id: integer().primaryKey(),
  position: integer(),
  icon: text(),
  name: text()
});
const food_meals = sqliteTable("food_meals", {
  id: integer().primaryKey(),
  food_day_id: integer().notNull(),
  position: integer().notNull(),
  product_id: integer(),
  dish_id: integer()
});
const food_settings = sqliteTable("food_settings", {
  id: integer().primaryKey(),
  training_task_id: integer()
});
const goals = sqliteTable("goals", {
  id: integer().primaryKey(),
  key: text().notNull(),
  position: integer().notNull(),
  is_deleted: integer({ mode: "boolean" }).default(false).notNull(),
  name: text().notNull(),
  days: text({ mode: "json" }),
  per_week: integer(),
  min: text(),
  plan: text(),
  remind: text()
});
const journal_entries = sqliteTable("journal_entries", {
  id: integer().primaryKey(),
  journal_id: integer().notNull(),
  date: text().notNull(),
  level: integer().notNull()
});
const journal_entry_reasons = sqliteTable("journal_entry_reasons", {
  id: integer().primaryKey(),
  entry_id: integer().notNull(),
  reason_id: integer().notNull(),
  position: integer().notNull()
});
const journal_reason_options = sqliteTable("journal_reason_options", {
  id: integer().primaryKey(),
  journal_id: integer().notNull(),
  reason_id: integer().notNull(),
  position: integer().notNull()
});
const journal_reasons = sqliteTable("journal_reasons", {
  id: integer().primaryKey(),
  label: text().notNull()
});
const journals = sqliteTable("journals", {
  id: integer().primaryKey(),
  name: text().notNull(),
  lag: real().notNull(),
  is_deleted: integer({ mode: "boolean" })
});
const medication_courses = sqliteTable("medication_courses", {
  id: integer().primaryKey(),
  start: text().notNull(),
  notes: text(),
  is_archived: integer({ mode: "boolean" })
});
const notes = sqliteTable("notes", {
  id: integer().primaryKey(),
  owner_kind: text(),
  owner_id: integer(),
  target_kind: text().notNull(),
  target_id: integer().notNull(),
  title: text(),
  text: text(),
  link: text(),
  at: text()
});
const pomodoro = sqliteTable("pomodoro", {
  id: integer().primaryKey(),
  key: text().notNull(),
  value: text({ mode: "json" }).notNull()
});
const product_marks = sqliteTable("product_marks", {
  id: integer().primaryKey(),
  product_id: integer().notNull(),
  position: integer().notNull(),
  mark_id: integer().notNull()
});
const products = sqliteTable("products", {
  id: integer().primaryKey(),
  name: text().notNull(),
  type: text().notNull(),
  is_archived: integer({ mode: "boolean" })
});
const project_links = sqliteTable("project_links", {
  id: integer().primaryKey(),
  project_id: integer().notNull(),
  position: integer().notNull(),
  title: text().notNull(),
  url: text().notNull()
});
const project_stage_tasks = sqliteTable("project_stage_tasks", {
  id: integer().primaryKey(),
  stage_id: integer().notNull(),
  position: integer().notNull(),
  task_id: integer().notNull()
});
const project_stages = sqliteTable("project_stages", {
  id: integer().primaryKey(),
  project_id: integer().notNull(),
  position: integer().notNull(),
  name: text().notNull()
});
const projects = sqliteTable("projects", {
  id: integer().primaryKey(),
  position: integer().notNull(),
  name: text().notNull(),
  status: text(),
  description: text(),
  cover: text(),
  result: text(),
  notes: text(),
  is_shown_in_calendar: integer({ mode: "boolean" })
});
const reward_purchases = sqliteTable("reward_purchases", {
  id: integer().primaryKey(),
  name: text().notNull(),
  price: real().notNull(),
  date: text().notNull()
});
const rewards = sqliteTable("rewards", {
  id: integer().primaryKey(),
  name: text().notNull(),
  cost: real().notNull()
});
const settings = sqliteTable("settings", {
  id: integer().primaryKey(),
  key: text().notNull(),
  value: text({ mode: "json" }).notNull()
});
const shopping_list = sqliteTable("shopping_list", {
  id: integer().primaryKey(),
  product_id: integer().notNull(),
  purchased_on: text()
});
const shopping_needs = sqliteTable("shopping_needs", {
  id: integer().primaryKey(),
  list_id: integer().notNull(),
  position: integer().notNull(),
  dish: text().notNull(),
  amount: text().notNull()
});
const task_occurrences = sqliteTable("task_occurrences", {
  id: integer().primaryKey(),
  task_id: integer(),
  parent: integer(),
  position: integer().notNull(),
  raw: text().notNull(),
  date: text(),
  status: text().notNull(),
  is_archived: integer({ mode: "boolean" }).default(false).notNull()
});
const task_steps = sqliteTable("task_steps", {
  id: integer().primaryKey(),
  task_id: integer().notNull(),
  position: integer().notNull(),
  name: text().notNull(),
  sticker: text()
});
const task_subtasks = sqliteTable("task_subtasks", {
  id: integer().primaryKey(),
  task_id: integer().notNull(),
  position: integer().notNull(),
  child_id: integer().notNull()
});
const tasks = sqliteTable("tasks", {
  id: integer().primaryKey(),
  name: text(),
  area: text(),
  difficulty: text(),
  daytime: text(),
  sticker: text(),
  goal_id: integer(),
  position: integer(),
  is_pool: integer({ mode: "boolean" }),
  current_variant: text(),
  after_id: integer(),
  composition_mode: text().default("subtasks").notNull(),
  variants: text({ mode: "json" }).default([]).notNull(),
  is_archived: integer({ mode: "boolean" }).default(false).notNull()
});
const weight_measurements = sqliteTable("weight_measurements", {
  id: integer().primaryKey(),
  date: text().notNull(),
  kg: real().notNull()
});
export {
  course_day_notes,
  course_marks,
  course_medicines,
  cycle_boundaries,
  dish_ingredient_alternatives,
  dish_ingredients,
  dish_types,
  dishes,
  finance_rules,
  food_days,
  food_marks,
  food_meals,
  food_settings,
  goals,
  journal_entries,
  journal_entry_reasons,
  journal_reason_options,
  journal_reasons,
  journals,
  medication_courses,
  notes,
  pomodoro,
  product_marks,
  products,
  project_links,
  project_stage_tasks,
  project_stages,
  projects,
  reward_purchases,
  rewards,
  settings,
  shopping_list,
  shopping_needs,
  task_occurrences,
  task_steps,
  task_subtasks,
  tasks,
  weight_measurements
};
/* eslint-enable padding-line-between-statements -- End generated code. */
