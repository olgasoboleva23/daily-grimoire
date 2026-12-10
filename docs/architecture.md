# Plugin architecture

## Changes at a glance

- `plugin/src/app` mounts Vue pages in one Obsidian tab. Dashboard assembles its cards in `pages/dashboard/ui/index.vue`.
- `plugin/src` groups code by what it owns. A **layer** sets import direction, a **slice** groups one subject such as `entities/task`, and a **segment** groups one role within it, such as `ui`.
- `plugin/src/app/main.ts` starts one vault observer. Each store declares its own file subscriptions.
- In `plugin/src`, put behavior on the class that owns it, general helpers in `lib/`, and component-local handlers in the Vue component’s `<script setup>`. Contracts may export checks directly from `contract/` modules.

## Data in the vault

Paths below are relative to `00 System/Data/`. The files in the table hold records keyed by ID. Their owners handle reads and writes.

| File | Entity | Contents |
|---|---|---|
| `Tasks/tasks.json` | task | Names and properties shared by occurrences, including Pool, variant order and archived task state. |
| `Projects/projects.json` | project | Project details, calendar-list visibility and ordered stages referencing task IDs. |
| `Projects/notes.json` | Projects page | Project and stage journal entries. |
| `cycle.json` | cycle | Dated starts and ends. The period length is stored separately in `config.json` under `cycle.period`. |
| `weight.json` | weight | One measurement per date, in kilograms. |
| `rewards.json` | shop | Rewards and their current prices in gold. |
| `purchases.json` | shop | Purchases with the date, name and price at the time of purchase. |
| `goals.json` | goal | Goals keyed by the same ID used in task records, with weekdays or a weekly target and a reminder time. |
| `Medication/courses.json` | course | Courses, medicines, daily marks and notes. |
| `Food/dishes.json` | dish | Recipes and their ingredients. |
| `Food/log.json` | food-log | Meals and notes keyed by date. |
| `Market/items.json` | product | Catalog records shared by Market, Recipes and Supplies. |
| `Market/list.json` | product | Open and completed shopping entries. Each refers to a product in `Market/items.json` and may carry ingredient quantities for recipes. |

`Tasks/Master.md` keeps the Tasks plugin's lines. The bank statement importer writes Markdown in `Finance/Ledger/`. Collection documents are also Markdown. Free journals, their settings and daily entries live in `journals.json`.

Use an installed plugin's public API for the behavior it owns when it fits the interaction and its cost. Tasks generates the next copy when a task is completed. Its v1 API accepts a task line and path. Winx uses `RepeatRule` for calendar previews and for the date offset when completing in the past. Drawing the calendar does not run completion commands.

## Reactive stores

A store owns current reactive data shared by components or open tabs. Declare stored fields in `state` and derived fields in `getters`. The shared `Store` makes state reactive and uses Vue’s `computed` to share calculated values across readers. Vue components name each store after its composable (`const goalStore = useGoalStore()`) and read fields such as `goalStore.goals` directly in templates or computed values. For example, the Market card and the Supplies page both read `productCatalogStore.products` and `shoppingListStore.entries`. The `Market` model joins the two by ID. Shop renders `rewardStore.rewards` and calculates the balance from earned gold and `purchaseStore.purchases`.

Repositories for JSON records use `Collection` in `shared/vault/collection.js`. Use `get(id)` for one record, `all()` for the keyed object and `entries(predicate)` for ID–record pairs in file order. For example, the recipe catalog selects visible dishes with `dishes.entries(record => !record.deleted)`. For writes, `add`, `update` and `remove` use current file contents. Use `edit` when several keys must change together. Whole documents such as finance rules, plugin settings and the Pomodoro timer keep their own defaults and save behavior.

A JSON repository owns the path and reads and writes the file. Its reader validates the stored format and prepares records for the store. Each file-backed store registers `vaultSync.watchFile({ path, onChange })` and assigns the result when the read succeeds. An invalid file leaves the last valid state available. A missing file delivers `null`, which the screen can distinguish from an empty collection. Operations check editor input against the contract before saving. Editors that need a fresh record read it from the repository.

`useCycleStore()` shares one `log` across Cycle, Weight and Level Today. The Cycle card builds one `CycleLog` from the raw boundaries and uses its sorted periods for the forecast, rows and charts. The Cycle and Level Today cards also use `period` from the current settings. A period change recalculates the forecast from the loaded dates. `entities/cycle/contract/cycle.yaml` generates the file validator and TypeScript declaration at build time. Settings defaults and prompt text live in `shared/config/constants/`. Readers import `settingsStore` and use named fields such as `settingsStore.theme`. Both the save operation and vault changes update that same reactive object so open windows see the new values.

The task store combines occurrences from `Master.md` with the task records and pool from `tasks.json`. Removing either file preserves the data supplied by the other. The project journal store belongs to the Projects page. Pomodoro shares one timer and its reactive display across tabs. Each card keeps its own mini or expanded layout. The Obsidian layout stores the calendar view, lower-panel filters and expanded No date list. The phone’s selected day and individual category folds are local to the open tab.

The vault observer owns the Obsidian file listeners. Unloading the plugin removes those listeners and invalidates pending reads. Registered paths resume on the next startup.

## Finding the owner

Paths below are relative to `plugin/src/`. The table lists layers from top to bottom. Import from lower layers through the slice's public `index.js`, for example `#/entities/task/index.js`. Inside a slice use relative paths. Review imports between slices on the same layer as errors. In `shared`, import UI components and library files directly. Use the public entries for config, host and vault.

| Segment | What belongs here |
|---|---|
| `model/` | Direct files define classes for things, with singular class and file names (for example, `CycleLog` in `cycleLog.js`). `RecordModel` is the base class for a model of one stored record (`id`, `record`, `toJSON()`). Its constructor uses Vue’s `markRaw` so reactive view state preserves the model instance and its private fields. Models without a stored record of their own, such as `Timer` and `CycleLog`, are plain classes in `model/`. Group projections with a common input on the class. A Vue store owns reactive state shared by components. Keep the store in `model/store/<slice>.js` (for example, `entities/cycle/model/store/cycle.js`), alongside `model/repository/`. A file-reading cache belongs with its repository. Use named modules in both folders. |
| `model/repository/` | Access to one vault file or file collection. Pass plain records to its writes. |
| `contract/` | Describe the accepted form fields, defaults and string trimming together in YAML using JSON Schema. The build compiles the schemas with Ajv. For forms, `check` returns the prepared value and preserves the original input, including after rejection. File schemas describe the stored format. Contract functions handle domain conversions and rules that need other records. |
| `operation/` | The data owner saves changes, checks fresh records, reports errors and implements undo. An entity owns its records. Pages and widgets own writes used only for their own data, such as the Projects journal. |
| `scenario/` | A feature coordinates steps shared across screens. A page coordinates its own flow, such as deleting a project, its journal entries and an unused cover. Scenarios call the owners’ operations. |
| `lib/` | Plain functions used by the slice, such as the Finance page’s report loader. |
| `ui/` | Vue pages, cards, windows and their controls. Dashboard places 12 card components. Cards render shared reactive fields directly. Screens that read files can use `UiWidget` for loading, file changes and retry. A module-level loader in the Vue file has the same identity across mounts. The `button` slot places an action beside the title. |

### Where functions belong

Prefer classes for project concepts with their own behavior. Compose them when one object needs another’s behavior: for example, `PomodoroStore` keeps a `Timer` and delegates timekeeping to it. A slice can share an instance through its public API.

Use a module of standalone functions only when the functions have no common object or instance state and callers can use them more simply by name. Contracts are the usual example: each check takes its input as an argument, and an operation can call `contract.course(input)` directly. Shared immutable schemas can stay in the contract module.

A standalone function is a named function declared at module scope, including an arrow function assigned to a variable. This rule covers both exported and private functions.

- When a function describes or acts on the thing represented by a class, make it a method or getter of that class.
- Put other standalone helpers in the owning slice’s `lib/`. For example, `widgets/cycle/lib/cycleChart.js` computes chart columns from a list of values. Use `shared/lib/` for general functions shared across slices.
- Inside a Vue component, define handlers and functions that work with that component’s data in `<script setup>`.

`app/tab/` mounts the pages. `shared/` holds the UI kit, styles, configuration and generic Obsidian and vault access. A slice keeps data and operations at their only place of use. Move them to a shared owner when a second consumer needs them.

`npm run lint` runs Steiger with `plugin/steiger.config.js`. The single-consumer rule warns across all layers so imports from widgets still count. Ten dashboard widget slices intentionally have one consumer. They own the views and reload rules for their cards. These slices are `cycle`, `daily-note`, `finance`, `goals`, `market`, `pomodoro`, `quests`, `savings`, `weight` and `xp`. Review additional warnings against the ownership rule.
