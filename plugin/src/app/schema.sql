-- Daily Grimoire SQLite schema, version 19.
PRAGMA foreign_keys = ON;

CREATE TABLE stickers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  path TEXT NOT NULL UNIQUE CHECK(length(trim(path)) > 0)
);
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0), area TEXT, difficulty TEXT,
  daytime TEXT CHECK(daytime IN ('morning','evening')),
  sticker_id INTEGER REFERENCES stickers(id) ON DELETE SET NULL, recurrence_rule TEXT,
  position INTEGER, is_pool INTEGER NOT NULL DEFAULT 0 CHECK(is_pool IN (0,1)), current_variant TEXT,
  composition_mode TEXT NOT NULL DEFAULT 'subtasks' CHECK(composition_mode IN ('subtasks','steps')),
  variants TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(variants) AND json_type(variants)='array'),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0,1))
);
CREATE TABLE task_subtasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  child_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  CHECK(task_id <> child_id), UNIQUE(task_id, position), UNIQUE(task_id, child_id)
);
CREATE INDEX task_subtasks_child ON task_subtasks(child_id);
CREATE TABLE task_steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  sticker_id INTEGER REFERENCES stickers(id) ON DELETE SET NULL,
  UNIQUE(task_id, position)
);
CREATE TABLE task_occurrences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) DEFERRABLE INITIALLY DEFERRED,
  parent INTEGER REFERENCES task_occurrences(id) ON DELETE SET NULL
    DEFERRABLE INITIALLY DEFERRED,
  position INTEGER NOT NULL,
  date TEXT CHECK(date(date, '+0 days') IS date),
  completed_on TEXT CHECK(date(completed_on, '+0 days') IS completed_on),
  skipped_on TEXT CHECK(date(skipped_on, '+0 days') IS skipped_on),
  daytime TEXT CHECK(daytime IN ('morning','day','evening','any')),
  day_position INTEGER CHECK(day_position >= 0),
  CHECK(parent <> id),
  CHECK(date IS NOT NULL OR completed_on IS NOT NULL),
  CHECK(completed_on IS NULL OR skipped_on IS NULL)
);
CREATE INDEX task_occurrences_task ON task_occurrences(task_id);
CREATE INDEX task_occurrences_date ON task_occurrences(date);
CREATE INDEX task_occurrences_parent ON task_occurrences(parent);
CREATE INDEX task_occurrences_position ON task_occurrences(position);

CREATE TRIGGER task_variant_insert AFTER INSERT ON tasks
WHEN NEW.current_variant IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM json_each(NEW.variants) WHERE type='text' AND value=NEW.current_variant
)
BEGIN SELECT RAISE(ABORT, 'current variant must belong to the task'); END;
CREATE TRIGGER task_variant_update AFTER UPDATE OF current_variant, variants ON tasks
WHEN NEW.current_variant IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM json_each(NEW.variants) WHERE type='text' AND value=NEW.current_variant
)
BEGIN SELECT RAISE(ABORT, 'current variant must belong to the task'); END;

CREATE TRIGGER task_nesting_insert AFTER INSERT ON task_subtasks
WHEN EXISTS (SELECT 1 FROM task_subtasks WHERE task_id=NEW.child_id OR child_id=NEW.task_id)
BEGIN SELECT RAISE(ABORT, 'subtasks cannot contain subtasks'); END;
CREATE TRIGGER task_nesting_update AFTER UPDATE OF task_id, child_id ON task_subtasks
WHEN EXISTS (SELECT 1 FROM task_subtasks WHERE task_id=NEW.child_id OR child_id=NEW.task_id)
BEGIN SELECT RAISE(ABORT, 'subtasks cannot contain subtasks'); END;

CREATE TRIGGER occurrence_cycle_insert AFTER INSERT ON task_occurrences
WHEN NEW.parent IS NOT NULL AND EXISTS (
  WITH RECURSIVE ancestors(id) AS (
    SELECT NEW.parent
    UNION
    SELECT parent FROM task_occurrences JOIN ancestors USING(id) WHERE parent IS NOT NULL
  )
  SELECT 1 FROM ancestors WHERE id=NEW.id
)
BEGIN SELECT RAISE(ABORT, 'circular occurrence parent'); END;
CREATE TRIGGER occurrence_cycle_update AFTER UPDATE OF parent, id ON task_occurrences
WHEN NEW.parent IS NOT NULL AND EXISTS (
  WITH RECURSIVE ancestors(id) AS (
    SELECT NEW.parent
    UNION
    SELECT parent FROM task_occurrences JOIN ancestors USING(id) WHERE parent IS NOT NULL
  )
  SELECT 1 FROM ancestors WHERE id=NEW.id
)
BEGIN SELECT RAISE(ABORT, 'circular occurrence parent'); END;

CREATE TRIGGER task_subtasks_insert BEFORE INSERT ON task_subtasks
WHEN (SELECT composition_mode FROM tasks WHERE id=NEW.task_id) <> 'subtasks'
BEGIN SELECT RAISE(ABORT, 'task composition mode does not match subtasks'); END;
CREATE TRIGGER task_subtasks_update BEFORE UPDATE OF task_id ON task_subtasks
WHEN (SELECT composition_mode FROM tasks WHERE id=NEW.task_id) <> 'subtasks'
BEGIN SELECT RAISE(ABORT, 'task composition mode does not match subtasks'); END;
CREATE TRIGGER task_steps_insert BEFORE INSERT ON task_steps
WHEN (SELECT composition_mode FROM tasks WHERE id=NEW.task_id) <> 'steps'
BEGIN SELECT RAISE(ABORT, 'task composition mode does not match steps'); END;
CREATE TRIGGER task_steps_update BEFORE UPDATE OF task_id ON task_steps
WHEN (SELECT composition_mode FROM tasks WHERE id=NEW.task_id) <> 'steps'
BEGIN SELECT RAISE(ABORT, 'task composition mode does not match steps'); END;
CREATE TRIGGER task_change_mode BEFORE UPDATE OF composition_mode ON tasks
WHEN (NEW.composition_mode='steps' AND EXISTS (SELECT 1 FROM task_subtasks WHERE task_id=NEW.id))
  OR (NEW.composition_mode='subtasks' AND EXISTS (SELECT 1 FROM task_steps WHERE task_id=NEW.id))
BEGIN SELECT RAISE(ABORT, 'remove previous task composition before changing mode'); END;


CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  type TEXT NOT NULL CHECK(type IN ('food','care','pet','home','health','other')),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0,1))
);

CREATE TABLE product_marks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  mark_id INTEGER NOT NULL REFERENCES food_marks(id),
  UNIQUE(product_id, position)
);

CREATE TABLE shopping_list (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  purchased_on TEXT CHECK(date(purchased_on, '+0 days') IS purchased_on)
);
CREATE UNIQUE INDEX shopping_list_open ON shopping_list(product_id) WHERE purchased_on IS NULL;
CREATE INDEX shopping_list_product ON shopping_list(product_id, purchased_on);

CREATE TABLE shopping_needs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  list_id INTEGER NOT NULL REFERENCES shopping_list(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  dish TEXT NOT NULL,
  amount TEXT NOT NULL,
  UNIQUE(list_id, position)
);
CREATE UNIQUE INDEX shopping_needs_request ON shopping_needs(list_id, dish, amount);

-- Recipes store amounts on ingredients, including the ingredients used as alternatives.
CREATE TABLE dishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  dish_type_id INTEGER REFERENCES dish_types(id), link TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0,1))
);

CREATE TABLE dish_ingredients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dish_id INTEGER NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  amount_value REAL, amount_to REAL, amount_text TEXT,
  amount_unit TEXT CHECK(amount_unit IN (
    'g','kg','ml','l','pc','tsp','tbsp','glass','clove','pinch','head','can','packet','cup','oz','lb'
  )),
  is_approximate INTEGER CHECK(is_approximate IN (0,1)),
  CHECK(amount_value IS NULL OR amount_text IS NULL),
  CHECK(amount_value IS NOT NULL OR
    (amount_to IS NULL AND amount_unit IS NULL AND is_approximate IS NULL))
);
CREATE INDEX dish_ingredients_dish ON dish_ingredients(dish_id);
CREATE INDEX dish_ingredients_product ON dish_ingredients(product_id);


CREATE TABLE dish_ingredient_alternatives (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ingredient_id INTEGER NOT NULL REFERENCES dish_ingredients(id) ON DELETE CASCADE,
  alternative_id INTEGER NOT NULL REFERENCES dish_ingredients(id) ON DELETE CASCADE,
  CHECK(ingredient_id <> alternative_id), UNIQUE(ingredient_id, alternative_id)
);
CREATE UNIQUE INDEX dish_ingredient_alternatives_target ON dish_ingredient_alternatives(alternative_id);

CREATE TRIGGER dish_alternative_insert AFTER INSERT ON dish_ingredient_alternatives
WHEN (SELECT dish_id FROM dish_ingredients WHERE id=NEW.ingredient_id)
  <> (SELECT dish_id FROM dish_ingredients WHERE id=NEW.alternative_id)
  OR EXISTS (SELECT 1 FROM dish_ingredient_alternatives
    WHERE alternative_id=NEW.ingredient_id OR ingredient_id=NEW.alternative_id)
BEGIN SELECT RAISE(ABORT, 'alternatives must belong to a main ingredient of the same dish'); END;
CREATE TRIGGER dish_alternative_update AFTER UPDATE OF ingredient_id, alternative_id ON dish_ingredient_alternatives
WHEN (SELECT dish_id FROM dish_ingredients WHERE id=NEW.ingredient_id)
  <> (SELECT dish_id FROM dish_ingredients WHERE id=NEW.alternative_id)
  OR EXISTS (SELECT 1 FROM dish_ingredient_alternatives
    WHERE alternative_id=NEW.ingredient_id OR ingredient_id=NEW.alternative_id)
BEGIN SELECT RAISE(ABORT, 'alternatives must belong to a main ingredient of the same dish'); END;

CREATE TRIGGER linked_ingredient_dish BEFORE UPDATE OF dish_id ON dish_ingredients
WHEN NEW.dish_id <> OLD.dish_id AND EXISTS (
  SELECT 1 FROM dish_ingredient_alternatives
  WHERE ingredient_id=OLD.id OR alternative_id=OLD.id
)
BEGIN SELECT RAISE(ABORT, 'unlink alternatives before moving an ingredient'); END;

CREATE TABLE goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  task_id INTEGER UNIQUE REFERENCES tasks(id) ON DELETE SET NULL,
  position INTEGER NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0 CHECK(is_deleted IN (0,1)),
  name TEXT NOT NULL,
  days TEXT CHECK(days IS NULL OR (json_valid(days) AND json_type(days)='array')),
  per_week INTEGER CHECK(per_week IS NULL OR (typeof(per_week)='integer' AND per_week > 0)),
  min TEXT,
  plan TEXT,
  remind TEXT CHECK(remind GLOB '[0-2][0-9]:[0-5][0-9]' AND remind < '24:00'),
  CHECK(days IS NULL OR per_week IS NULL)
);

CREATE TRIGGER goal_weekdays_insert AFTER INSERT ON goals
WHEN NEW.days IS NOT NULL AND EXISTS (
  SELECT 1 FROM json_each(NEW.days) WHERE type <> 'integer' OR value NOT BETWEEN 1 AND 7
)
BEGIN SELECT RAISE(ABORT, 'goal days must be weekdays from 1 to 7'); END;
CREATE TRIGGER goal_weekdays_update AFTER UPDATE OF days ON goals
WHEN NEW.days IS NOT NULL AND EXISTS (
  SELECT 1 FROM json_each(NEW.days) WHERE type <> 'integer' OR value NOT BETWEEN 1 AND 7
)
BEGIN SELECT RAISE(ABORT, 'goal days must be weekdays from 1 to 7'); END;

CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  position INTEGER NOT NULL,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  status TEXT CHECK(status IN ('idea','active','paused','done')),
  description TEXT,
  cover TEXT,
  result TEXT,
  is_shown_in_calendar INTEGER CHECK (is_shown_in_calendar IN (0, 1)),
  notes TEXT
);
CREATE TABLE project_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  UNIQUE(project_id, position)
);
CREATE TABLE project_stages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  name TEXT NOT NULL,
  UNIQUE(project_id, position)
);
CREATE TABLE project_stage_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stage_id INTEGER NOT NULL REFERENCES project_stages(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  UNIQUE(stage_id, position), UNIQUE(stage_id, task_id)
);
CREATE INDEX project_stage_tasks_task ON project_stage_tasks(task_id);
-- Project journal entries can refer to the project, one of its stages or a task.
CREATE TABLE notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_kind TEXT NOT NULL CHECK(owner_kind = 'project'),
  owner_id INTEGER NOT NULL,
  target_kind TEXT NOT NULL CHECK(target_kind IN ('project','stage','task')),
  target_id INTEGER NOT NULL,
  title TEXT,
  text TEXT,
  link TEXT,
  at TEXT NOT NULL,
  CHECK(length(trim(coalesce(title,'') || coalesce(text,'') || coalesce(link,''))) > 0)
);

CREATE TABLE food_days (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL UNIQUE CHECK(date(date, '+0 days') IS date), note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE food_meals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  food_day_id INTEGER NOT NULL REFERENCES food_days(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  product_id INTEGER REFERENCES products(id), dish_id INTEGER REFERENCES dishes(id),
  CHECK((product_id IS NOT NULL) <> (dish_id IS NOT NULL)),
  UNIQUE(food_day_id, position)
);
CREATE INDEX food_meals_product ON food_meals(product_id);
CREATE INDEX food_meals_dish ON food_meals(dish_id);
-- Only built-in labels need a translation key. Renaming a row leaves its ID intact.
CREATE TABLE meal_slots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  default_key TEXT UNIQUE,
  name TEXT CHECK(length(trim(name)) > 0),
  position INTEGER NOT NULL,
  is_cooking_enabled INTEGER NOT NULL DEFAULT 0 CHECK(is_cooking_enabled IN (0,1)),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0,1)),
  CHECK(name IS NOT NULL OR default_key IS NOT NULL)
);
INSERT INTO meal_slots(default_key,position,is_cooking_enabled) VALUES
  ('breakfast',0,0),('lunch',1,1),('dinner',2,1),('snack',3,0);

-- One batch has a calendar cell per day. A logged serving is independent of its plan.
CREATE TABLE meal_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slot_id INTEGER NOT NULL REFERENCES meal_slots(id),
  product_id INTEGER REFERENCES products(id),
  dish_id INTEGER REFERENCES dishes(id),
  CHECK((product_id IS NOT NULL) <> (dish_id IS NOT NULL)),
  UNIQUE(id, slot_id)
);
CREATE TABLE meal_plan_days (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id INTEGER NOT NULL,
  slot_id INTEGER NOT NULL,
  date TEXT NOT NULL CHECK(date(date, '+0 days') IS date),
  meal_id INTEGER UNIQUE REFERENCES food_meals(id) ON DELETE SET NULL,
  is_skipped INTEGER NOT NULL DEFAULT 0 CHECK(is_skipped IN (0,1)),
  CHECK(meal_id IS NULL OR is_skipped = 0),
  FOREIGN KEY(plan_id, slot_id) REFERENCES meal_plans(id, slot_id) ON DELETE CASCADE,
  UNIQUE(date, slot_id)
);
CREATE INDEX meal_plan_days_plan ON meal_plan_days(plan_id, date);

-- Food panel membership survives removing a meal or cancelling one calendar date.
CREATE TABLE food_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL UNIQUE REFERENCES tasks(id) ON DELETE CASCADE
);
CREATE TABLE meal_plan_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day_id INTEGER NOT NULL REFERENCES meal_plan_days(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('cook','prepare')),
  occurrence_id INTEGER NOT NULL REFERENCES task_occurrences(id) ON DELETE CASCADE,
  UNIQUE(day_id, role)
);
CREATE INDEX meal_plan_tasks_occurrence ON meal_plan_tasks(occurrence_id);

CREATE TABLE food_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT CHECK(id=1),
  training_task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL
);
CREATE TABLE food_marks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, position INTEGER, icon TEXT, name TEXT
);
INSERT INTO food_settings(id) VALUES(1);
INSERT INTO food_marks(id,position,icon,name) VALUES
  (1,0,'🍫','какао'),(2,1,'🥛','молоко'),(3,2,'🥛↓','безлактозное молоко');


CREATE TABLE weight_measurements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL CHECK(date(date, '+0 days') IS date), kg REAL NOT NULL CHECK(typeof(kg)='real' AND kg > 0)
);
CREATE INDEX weight_measurements_date ON weight_measurements(date);
CREATE TABLE journals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
  lag REAL NOT NULL CHECK(typeof(lag)='real'), is_deleted INTEGER NOT NULL DEFAULT 0 CHECK(is_deleted IN (0,1))
);
CREATE TABLE journal_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  journal_id INTEGER NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  date TEXT NOT NULL CHECK(date(date, '+0 days') IS date),
  level INTEGER NOT NULL CHECK(level IN (0,1,2,3)), UNIQUE(journal_id, date)
);
CREATE TABLE journal_reasons (
  id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL UNIQUE
);
CREATE TABLE journal_reason_options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  journal_id INTEGER NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  reason_id INTEGER NOT NULL REFERENCES journal_reasons(id),
  position INTEGER NOT NULL, UNIQUE(journal_id, position)
);
CREATE TABLE journal_entry_reasons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id INTEGER NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  reason_id INTEGER NOT NULL REFERENCES journal_reasons(id),
  position INTEGER NOT NULL, UNIQUE(entry_id, position)
);


CREATE TABLE medication_courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  start TEXT NOT NULL CHECK(date(start, '+0 days') IS start),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0,1)),
  notes TEXT
);
CREATE TABLE course_medicines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES medication_courses(id) ON DELETE CASCADE,
  position INTEGER NOT NULL, name TEXT NOT NULL CHECK(length(trim(name)) > 0), dose TEXT,
  meal TEXT CHECK(meal IN ('before','after','sleep','any')),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK(is_archived IN (0,1))
);
CREATE UNIQUE INDEX course_medicine_position
  ON course_medicines(course_id, position) WHERE is_archived = 0;
CREATE TABLE course_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id INTEGER NOT NULL REFERENCES course_medicines(id) ON DELETE CASCADE,
  daytime TEXT NOT NULL CHECK(daytime IN ('morning','day','evening','any')),
  day_from INTEGER NOT NULL CHECK(typeof(day_from) = 'integer' AND day_from BETWEEN 1 AND 365),
  day_to INTEGER NOT NULL CHECK(typeof(day_to) = 'integer' AND day_to BETWEEN day_from AND 365)
);
CREATE INDEX course_schedule_medicine ON course_schedules(medicine_id);
CREATE TABLE course_doses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id INTEGER NOT NULL REFERENCES course_medicines(id) ON DELETE RESTRICT,
  date TEXT NOT NULL CHECK(date(date, '+0 days') IS date),
  daytime TEXT NOT NULL CHECK(daytime IN ('morning','day','evening','any')),
  mark TEXT CHECK(mark IN ('✅','❌')),
  UNIQUE(medicine_id, date, daytime)
);

CREATE TABLE course_day_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES medication_courses(id) ON DELETE CASCADE,
  date TEXT NOT NULL CHECK(date(date, '+0 days') IS date),
  note TEXT NOT NULL, UNIQUE(course_id, date)
);

CREATE INDEX notes_owner ON notes(owner_kind, owner_id);

CREATE TRIGGER project_delete_notes AFTER DELETE ON projects
BEGIN
  DELETE FROM notes WHERE owner_kind = 'project' AND owner_id = OLD.id;
END;
CREATE TRIGGER stage_retarget_notes AFTER DELETE ON project_stages
WHEN EXISTS (SELECT 1 FROM projects WHERE id = OLD.project_id)
BEGIN
  UPDATE notes SET target_kind = 'project', target_id = OLD.project_id
    WHERE owner_kind = 'project' AND owner_id = OLD.project_id
      AND target_kind = 'stage' AND target_id = OLD.id;
END;

-- Task history can outlive its target. Recheck references only when assigning them.
CREATE TRIGGER notes_reference_insert BEFORE INSERT ON notes
BEGIN
  SELECT RAISE(ABORT, 'invalid project note') WHERE
    NOT EXISTS (SELECT 1 FROM projects WHERE id = NEW.owner_id)
    OR (NEW.target_kind = 'project' AND NEW.target_id <> NEW.owner_id)
    OR (NEW.target_kind = 'stage' AND NOT EXISTS (SELECT 1 FROM project_stages
      WHERE id = NEW.target_id AND project_id = NEW.owner_id))
    OR (NEW.target_kind = 'task' AND NOT EXISTS (SELECT 1 FROM tasks WHERE id = NEW.target_id));
END;
CREATE TRIGGER notes_reference_update BEFORE UPDATE OF owner_kind, owner_id, target_kind, target_id ON notes
BEGIN
  SELECT RAISE(ABORT, 'invalid project note') WHERE
    NOT EXISTS (SELECT 1 FROM projects WHERE id = NEW.owner_id)
    OR (NEW.target_kind = 'project' AND NEW.target_id <> NEW.owner_id)
    OR (NEW.target_kind = 'stage' AND NOT EXISTS (SELECT 1 FROM project_stages
      WHERE id = NEW.target_id AND project_id = NEW.owner_id))
    OR (NEW.target_kind = 'task' AND NOT EXISTS (SELECT 1 FROM tasks WHERE id = NEW.target_id));
END;

CREATE TRIGGER course_archive_medicine BEFORE UPDATE OF is_archived ON course_medicines
WHEN NEW.is_archived = 1 AND EXISTS (SELECT 1 FROM course_schedules WHERE medicine_id = NEW.id)
BEGIN
  SELECT RAISE(ABORT, 'archived medicine has a schedule');
END;
CREATE TRIGGER course_schedule_insert AFTER INSERT ON course_schedules
BEGIN
  SELECT RAISE(ABORT, 'archived medicine has a schedule')
    WHERE EXISTS (SELECT 1 FROM course_medicines WHERE id = NEW.medicine_id AND is_archived = 1);
  SELECT RAISE(ABORT, 'overlapping medicine schedules')
    WHERE EXISTS (SELECT 1 FROM course_schedules
      WHERE medicine_id = NEW.medicine_id AND id <> NEW.id
        AND (daytime = NEW.daytime OR daytime = 'any' OR NEW.daytime = 'any')
        AND day_from <= NEW.day_to AND day_to >= NEW.day_from);
END;
CREATE TRIGGER course_schedule_update AFTER UPDATE ON course_schedules
BEGIN
  SELECT RAISE(ABORT, 'archived medicine has a schedule')
    WHERE EXISTS (SELECT 1 FROM course_medicines WHERE id = NEW.medicine_id AND is_archived = 1);
  SELECT RAISE(ABORT, 'overlapping medicine schedules')
    WHERE EXISTS (SELECT 1 FROM course_schedules
      WHERE medicine_id = NEW.medicine_id AND id <> NEW.id
        AND (daytime = NEW.daytime OR daytime = 'any' OR NEW.daytime = 'any')
        AND day_from <= NEW.day_to AND day_to >= NEW.day_from);
END;

-- Keep past marks independent of subsequent changes to the plan.
CREATE VIEW course_schedule_dates AS
  SELECT s.medicine_id, s.daytime,
    date(c.start, '+' || (s.day_from - 1) || ' days') AS first_date,
    date(c.start, '+' || (s.day_to - 1) || ' days') AS last_date
  FROM course_schedules s JOIN course_medicines m ON m.id = s.medicine_id
  JOIN medication_courses c ON c.id = m.course_id;
CREATE TRIGGER course_dose_insert BEFORE INSERT ON course_doses
WHEN NOT EXISTS (SELECT 1 FROM course_schedule_dates
  WHERE medicine_id = NEW.medicine_id AND daytime = NEW.daytime
    AND NEW.date BETWEEN first_date AND last_date)
BEGIN
  SELECT RAISE(ABORT, 'dose outside schedule');
END;
CREATE TRIGGER course_dose_update BEFORE UPDATE OF medicine_id, date, daytime ON course_doses
WHEN NOT EXISTS (SELECT 1 FROM course_schedule_dates
  WHERE medicine_id = NEW.medicine_id AND daytime = NEW.daytime
    AND NEW.date BETWEEN first_date AND last_date)
BEGIN
  SELECT RAISE(ABORT, 'dose outside schedule');
END;
CREATE TRIGGER course_dose_clear AFTER UPDATE OF mark ON course_doses
WHEN NEW.mark IS NULL AND NOT EXISTS (SELECT 1 FROM course_schedule_dates
  WHERE medicine_id = NEW.medicine_id AND daytime = NEW.daytime
    AND NEW.date BETWEEN first_date AND last_date)
BEGIN
  DELETE FROM course_doses WHERE id = NEW.id;
END;

CREATE TABLE cycle_boundaries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK(kind IN ('start','end')),
  date TEXT NOT NULL CHECK(date(date, '+0 days') IS date)
);
CREATE INDEX cycle_boundaries_date ON cycle_boundaries(date);
CREATE UNIQUE INDEX cycle_boundaries_kind_date ON cycle_boundaries(kind, date);
CREATE TABLE rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, cost REAL NOT NULL
);
CREATE TABLE reward_purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, price REAL NOT NULL,
  date TEXT NOT NULL CHECK(date(date, '+0 days') IS date)
);

CREATE TABLE preferences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK(kind IN ('settings','pomodoro','finance_rules')),
  key TEXT NOT NULL,
  value TEXT NOT NULL CHECK(json_valid(value)),
  UNIQUE(kind, key)
);
CREATE TABLE dish_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  name TEXT,
  position INTEGER UNIQUE CHECK(position IS NULL OR position >= 0),
  extra TEXT CHECK(extra IS NULL OR (json_valid(extra) AND json_type(extra)='object'))
);
INSERT INTO dish_types(key,name,position) VALUES
  ('soup','Soups',0), ('main','Mains',1), ('dessert','Desserts',2);


PRAGMA user_version = 19;
