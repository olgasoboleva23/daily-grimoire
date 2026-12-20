// Generated from app/schema.sql by npm run db:generate.
/* eslint-disable padding-line-between-statements -- Formatted by esbuild. */
import { sqliteTable, integer, text, real } from "drizzle-orm/sqlite-core";
const course_day_notes = sqliteTable("course_day_notes", {
  id: integer().primaryKey(),
  course_id: integer().notNull(),
  date: text().notNull(),
  note: text().notNull()
});
const course_doses = sqliteTable("course_doses", {
  id: integer().primaryKey(),
  medicine_id: integer().notNull(),
  date: text().notNull(),
  daytime: text().notNull(),
  mark: text()
});
const course_medicines = sqliteTable("course_medicines", {
  id: integer().primaryKey(),
  course_id: integer().notNull(),
  position: integer().notNull(),
  name: text().notNull(),
  dose: text(),
  meal: text(),
  is_archived: integer({ mode: "boolean" }).default(false).notNull()
});
const course_schedules = sqliteTable("course_schedules", {
  id: integer().primaryKey(),
  medicine_id: integer().notNull(),
  daytime: text().notNull(),
  day_from: integer().notNull(),
  day_to: integer().notNull()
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
  is_archived: integer({ mode: "boolean" }).default(false).notNull()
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
const food_tasks = sqliteTable("food_tasks", {
  id: integer().primaryKey(),
  task_id: integer().notNull()
});
const goals = sqliteTable("goals", {
  id: integer().primaryKey(),
  key: text().notNull(),
  task_id: integer(),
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
  is_deleted: integer({ mode: "boolean" }).default(false).notNull()
});
const meal_plan_days = sqliteTable("meal_plan_days", {
  id: integer().primaryKey(),
  plan_id: integer().notNull(),
  slot_id: integer().notNull(),
  date: text().notNull(),
  meal_id: integer(),
  is_skipped: integer({ mode: "boolean" }).default(false).notNull()
});
const meal_plan_tasks = sqliteTable("meal_plan_tasks", {
  id: integer().primaryKey(),
  day_id: integer().notNull(),
  role: text().notNull(),
  occurrence_id: integer().notNull()
});
const meal_plans = sqliteTable("meal_plans", {
  id: integer().primaryKey(),
  slot_id: integer().notNull(),
  product_id: integer(),
  dish_id: integer()
});
const meal_slots = sqliteTable("meal_slots", {
  id: integer().primaryKey(),
  default_key: text(),
  name: text(),
  position: integer().notNull(),
  is_cooking_enabled: integer({ mode: "boolean" }).default(false).notNull(),
  is_archived: integer({ mode: "boolean" }).default(false).notNull()
});
const medication_courses = sqliteTable("medication_courses", {
  id: integer().primaryKey(),
  start: text().notNull(),
  is_archived: integer({ mode: "boolean" }).default(false).notNull(),
  notes: text()
});
const notes = sqliteTable("notes", {
  id: integer().primaryKey(),
  owner_kind: text().notNull(),
  owner_id: integer().notNull(),
  target_kind: text().notNull(),
  target_id: integer().notNull(),
  title: text(),
  text: text(),
  link: text(),
  at: text().notNull()
});
const preferences = sqliteTable("preferences", {
  id: integer().primaryKey(),
  kind: text().notNull(),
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
  is_archived: integer({ mode: "boolean" }).default(false).notNull()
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
  is_shown_in_calendar: integer({ mode: "boolean" }),
  notes: text()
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
const stickers = sqliteTable("stickers", {
  id: integer().primaryKey(),
  path: text().notNull()
});
const task_occurrences = sqliteTable("task_occurrences", {
  id: integer().primaryKey(),
  task_id: integer().notNull(),
  parent: integer(),
  position: integer().notNull(),
  date: text(),
  completed_on: text(),
  skipped_on: text(),
  daytime: text(),
  day_position: integer()
});
const task_steps = sqliteTable("task_steps", {
  id: integer().primaryKey(),
  task_id: integer().notNull(),
  position: integer().notNull(),
  name: text().notNull(),
  sticker_id: integer()
});
const task_subtasks = sqliteTable("task_subtasks", {
  id: integer().primaryKey(),
  task_id: integer().notNull(),
  position: integer().notNull(),
  child_id: integer().notNull()
});
const tasks = sqliteTable("tasks", {
  id: integer().primaryKey(),
  name: text().notNull(),
  area: text(),
  difficulty: text(),
  daytime: text(),
  sticker_id: integer(),
  recurrence_rule: text(),
  position: integer(),
  is_pool: integer({ mode: "boolean" }).default(false).notNull(),
  current_variant: text(),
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
  course_doses,
  course_medicines,
  course_schedules,
  cycle_boundaries,
  dish_ingredient_alternatives,
  dish_ingredients,
  dish_types,
  dishes,
  food_days,
  food_marks,
  food_meals,
  food_settings,
  food_tasks,
  goals,
  journal_entries,
  journal_entry_reasons,
  journal_reason_options,
  journal_reasons,
  journals,
  meal_plan_days,
  meal_plan_tasks,
  meal_plans,
  meal_slots,
  medication_courses,
  notes,
  preferences,
  product_marks,
  products,
  project_links,
  project_stage_tasks,
  project_stages,
  projects,
  reward_purchases,
  rewards,
  shopping_list,
  shopping_needs,
  stickers,
  task_occurrences,
  task_steps,
  task_subtasks,
  tasks,
  weight_measurements
};
/* eslint-enable padding-line-between-statements -- End generated code. */
