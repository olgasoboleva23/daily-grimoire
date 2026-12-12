// Where the plugin keeps its notes and files: 00 System/Data (and the pictures and sounds in 00
// System/Assets), the same in every vault. Dataview takes a note's path without ".md"
// (`"${GOALS}"`), the vault with it (`${GOALS}.md`).
export const DATA = "00 System/Data";

export const DATABASE = `${DATA}/daily-grimoire.sqlite`;

export const TASKS = `${DATA}/Tasks`;

export const MASTER = `${TASKS}/Master.md`, POOL = `${TASKS}/Pool.md`;

// the old notes kept by the Migrate tasks command
export const MASTER_OLD = `${TASKS}/Master (old).md`, POOL_OLD = `${TASKS}/Pool (old).md`;

// the plugin's part of every task (name, difficulty, area…), an object by id
export const TASK_RECORDS = `${TASKS}/tasks.json`;

// the projects (stages of task ids), an object by id, in the order of the file
export const NOTES = `${DATA}/Projects/notes.json`;

export const PROJECTS = `${DATA}/Projects/projects.json`;

export const GOALS = `${DATA}/Goals`, GOALS_JSON = `${DATA}/goals.json`;

export const FINANCE_PAGE = "02 Areas/Finance.md";

export const LEDGER = `${DATA}/Finance/Ledger`, RULES = `${DATA}/Finance/rules.json`;

export const REWARDS = `${DATA}/rewards.json`, PURCHASES_JSON = `${DATA}/purchases.json`;

export const SUPPLIES = `${DATA}/Supplies`;

export const MARKET_LIST = `${DATA}/Market/list.json`;

// Market catalog.
export const MARKET_RECORDS = `${DATA}/Market/items.json`;

export const SAVINGS = `${DATA}/Savings`;

// Measurements and journal settings with daily levels and reasons.
export const WEIGHT_JSON = `${DATA}/weight.json`, JOURNALS_JSON = `${DATA}/journals.json`;

// Food catalog, settings, legacy journal path and medication courses.
export const DISHES = `${DATA}/Food/dishes.json`;

export const FOOD_DATA = `${DATA}/Food/food.json`, FOOD_LOG = `${DATA}/Food/log.json`;

export const COURSES = `${DATA}/Medication/courses.json`;

export const CYCLE_JSON = `${DATA}/cycle.json`;

export const POMODORO = `${DATA}/pomodoro.json`;

export const CONFIG = `${DATA}/config.json`;

export const ASSETS = "00 System/Assets", STICKERS = `${ASSETS}/stickers`;

export const THEME_IMAGES = `${ASSETS}/themes`;

export const SOUNDS = `${ASSETS}/winx music`;

// the daily notes: the folder set in Obsidian's Daily notes (the vault's root when none)
export const dailyFolder = app =>
  app.internalPlugins.getPluginById("daily-notes")?.instance?.options?.folder
    ?.replace(/\/$/, "") ?? "";
