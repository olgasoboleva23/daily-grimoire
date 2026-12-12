-- Daily Grimoire SQLite schema, version 6.

PRAGMA foreign_keys = ON;

-- Tasks

CREATE TABLE tasks (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT, area TEXT, difficulty TEXT, daytime TEXT, sticker TEXT, goal TEXT,
  position INTEGER, pool INTEGER CHECK(pool IN (0,1)), current_variant TEXT, after_id TEXT,
  composition_mode TEXT NOT NULL DEFAULT 'subtasks' CHECK(composition_mode IN ('subtasks','steps')),
  variants TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(variants) AND json_type(variants)='array'),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0,1)),
  UNIQUE(id, composition_mode)
);
CREATE TABLE task_subtasks (
  task_id TEXT NOT NULL,
  composition_mode TEXT GENERATED ALWAYS AS ('subtasks'),
  position INTEGER NOT NULL,
  child_id TEXT NOT NULL REFERENCES tasks(id) DEFERRABLE INITIALLY DEFERRED,
  PRIMARY KEY(task_id, position), UNIQUE(task_id, child_id),
  FOREIGN KEY(task_id, composition_mode) REFERENCES tasks(id, composition_mode) ON DELETE CASCADE
);
CREATE INDEX task_subtasks_child ON task_subtasks(child_id);
CREATE TABLE task_steps (
  task_id TEXT NOT NULL,
  composition_mode TEXT GENERATED ALWAYS AS ('steps'),
  position INTEGER NOT NULL,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  sticker TEXT,
  PRIMARY KEY(task_id, position),
  FOREIGN KEY(task_id, composition_mode) REFERENCES tasks(id, composition_mode) ON DELETE CASCADE
);
CREATE TABLE task_occurrences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT REFERENCES tasks(id) DEFERRABLE INITIALLY DEFERRED,
  parent INTEGER REFERENCES task_occurrences(id)
    DEFERRABLE INITIALLY DEFERRED, position INTEGER NOT NULL, raw TEXT NOT NULL,
  date TEXT, status TEXT NOT NULL,
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0,1))
);
CREATE INDEX task_occurrences_task ON task_occurrences(task_id);
CREATE INDEX task_occurrences_date ON task_occurrences(date);
CREATE INDEX task_occurrences_parent ON task_occurrences(parent);
CREATE INDEX task_occurrences_position ON task_occurrences(position);

-- Food journal

CREATE TABLE food_days (
  date TEXT PRIMARY KEY NOT NULL, note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE food_meals (
  date TEXT NOT NULL REFERENCES food_days(date) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  product_id TEXT REFERENCES products(id),
  dish_id TEXT REFERENCES dishes(id),
  CHECK((product_id IS NOT NULL) <> (dish_id IS NOT NULL)),
  PRIMARY KEY(date, position)
);

-- Measurements and journals

CREATE TABLE weight_measurements (
  id TEXT PRIMARY KEY NOT NULL, date TEXT NOT NULL CHECK(date(date, '+0 days') IS date),
  kg REAL NOT NULL CHECK(typeof(kg) = 'real')
);
CREATE INDEX weight_measurements_date ON weight_measurements(date);

CREATE TABLE journals (
  id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL,
  reasons TEXT NOT NULL CHECK(json_valid(reasons) AND json_type(reasons)='array'),
  lag REAL NOT NULL CHECK(typeof(lag)='real'), deleted INTEGER CHECK(deleted IN (0,1))
);
CREATE TABLE journal_entries (
  journal_id TEXT NOT NULL REFERENCES journals(id),
  date TEXT NOT NULL CHECK(date(date, '+0 days') IS date),
  level INTEGER NOT NULL CHECK(level IN (0,1,2,3)),
  reasons TEXT NOT NULL CHECK(json_valid(reasons) AND json_type(reasons)='array'),
  PRIMARY KEY(journal_id, date)
);

-- Products and shopping

CREATE TABLE products (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('food','care','pet','home','health','other')),
  is_archived INTEGER CHECK(is_archived IN (0,1))
);

CREATE TABLE product_marks (
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  mark TEXT NOT NULL,
  PRIMARY KEY(product_id, position)
);

CREATE TABLE shopping_list (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id TEXT NOT NULL REFERENCES products(id),
  purchased_on TEXT
);
CREATE INDEX shopping_list_product ON shopping_list(product_id, purchased_on);

CREATE TABLE shopping_needs (
  list_id INTEGER NOT NULL REFERENCES shopping_list(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  dish TEXT NOT NULL,
  amount TEXT NOT NULL,
  PRIMARY KEY(list_id, position)
);
CREATE UNIQUE INDEX shopping_needs_request ON shopping_needs(list_id, dish, amount);

-- Recipes store amounts on ingredients, including the ingredients used as alternatives.
CREATE TABLE dishes (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  type TEXT, link TEXT,
  is_archived INTEGER CHECK(is_archived IN (0,1))
);

CREATE TABLE dish_ingredients (
  dish_id TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  product_id TEXT NOT NULL REFERENCES products(id),
  amount_value REAL, amount_to REAL, amount_text TEXT,
  amount_unit TEXT CHECK(amount_unit IN (
    'g','kg','ml','l','pc','tsp','tbsp','glass','clove','pinch','head','can','packet','cup','oz','lb'
  )),
  amount_approximate INTEGER CHECK(amount_approximate IN (0,1)),
  PRIMARY KEY(dish_id, position)
);
CREATE INDEX dish_ingredients_product ON dish_ingredients(product_id);

CREATE TABLE dish_ingredient_alternatives (
  dish_id TEXT NOT NULL,
  ingredient_position INTEGER NOT NULL,
  alternative_position INTEGER NOT NULL CHECK(alternative_position > ingredient_position),
  PRIMARY KEY(dish_id, ingredient_position, alternative_position),
  FOREIGN KEY(dish_id, ingredient_position) REFERENCES dish_ingredients(dish_id, position) ON DELETE CASCADE,
  FOREIGN KEY(dish_id, alternative_position) REFERENCES dish_ingredients(dish_id, position) ON DELETE CASCADE
);
CREATE INDEX dish_ingredient_alternatives_target
  ON dish_ingredient_alternatives(dish_id, alternative_position);

-- Goals keep their external keys even when a previously linked goal is removed.
CREATE TABLE goals (
  id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, days TEXT CHECK(json_valid(days) OR days IS NULL),
  per_week INTEGER, min TEXT, plan TEXT, remind TEXT
);

CREATE TABLE projects (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  status TEXT,
  description TEXT,
  cover TEXT,
  result TEXT,
  notes TEXT,
  show_in_calendar INTEGER CHECK (show_in_calendar IN (0, 1))
);
CREATE TABLE project_links (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  PRIMARY KEY(project_id, position)
);
CREATE TABLE project_stages (
  id TEXT PRIMARY KEY NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  UNIQUE(project_id, position)
);
CREATE TABLE project_stage_tasks (
  stage_id TEXT NOT NULL REFERENCES project_stages(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  task_id TEXT NOT NULL,
  PRIMARY KEY(stage_id, position)
);
CREATE INDEX project_stage_tasks_task ON project_stage_tasks(task_id);
CREATE TABLE project_notes (
  id TEXT PRIMARY KEY NOT NULL,
  owner_kind TEXT,
  owner_id TEXT,
  target_kind TEXT NOT NULL,
  target_id TEXT NOT NULL,
  title TEXT,
  text TEXT,
  link TEXT,
  at TEXT,
  CHECK ((owner_kind IS NULL) = (owner_id IS NULL))
);

-- Food settings and ordered mark definitions

CREATE TABLE food_settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  -- The Food journal keeps showing the selected ID after the task leaves the catalog.
  training_task_id TEXT
);
CREATE TABLE food_marks (
  position INTEGER PRIMARY KEY,
  tag TEXT, icon TEXT NOT NULL, name TEXT
);

-- Medication courses, prescribed schedules and daily history

CREATE TABLE medication_courses (
  id TEXT PRIMARY KEY NOT NULL, start TEXT NOT NULL, notes TEXT,
  is_archived INTEGER CHECK(is_archived IN (0,1))
);
CREATE TABLE course_medicines (
  course_id TEXT NOT NULL REFERENCES medication_courses(id) ON DELETE CASCADE,
  position INTEGER NOT NULL, name TEXT NOT NULL, code TEXT, dose TEXT, meal TEXT,
  times TEXT CHECK(times IS NULL OR (json_valid(times) AND json_type(times)='array')),
  ranges TEXT CHECK(ranges IS NULL OR (json_valid(ranges) AND json_type(ranges)='array')),
  PRIMARY KEY(course_id, position)
);
CREATE TABLE course_marks (
  course_id TEXT NOT NULL REFERENCES medication_courses(id) ON DELETE CASCADE,
  date TEXT NOT NULL, dose_key TEXT NOT NULL, mark TEXT NOT NULL,
  PRIMARY KEY(course_id, date, dose_key)
);
CREATE TABLE course_day_notes (
  course_id TEXT NOT NULL REFERENCES medication_courses(id) ON DELETE CASCADE,
  date TEXT NOT NULL, note TEXT NOT NULL,
  PRIMARY KEY(course_id, date)
);

-- Cycle boundaries and purchases for gold.
CREATE TABLE cycle_boundaries (
  id TEXT PRIMARY KEY NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('start','end')),
  date TEXT NOT NULL CHECK(date(date, '+0 days') IS date)
);
CREATE TABLE rewards (
  id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, cost REAL NOT NULL
);
CREATE TABLE reward_purchases (
  id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, price REAL NOT NULL, date TEXT NOT NULL
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL CHECK (json_valid(value))
);

CREATE TABLE pomodoro (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL CHECK (json_valid(value))
);

CREATE TABLE finance_rules (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL CHECK (json_valid(value))
);

PRAGMA user_version = 6;
