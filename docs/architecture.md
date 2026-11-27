# Plugin architecture

## Changes at a glance

- `plugin/src/app` mounts Vue pages in one Obsidian tab. Dashboard assembles its cards in `pages/dashboard/ui/index.vue`.
- `plugin/src` groups code by what it owns. A **layer** sets import direction, a **slice** groups one subject such as `entities/task`, and a **segment** groups one role within it, such as `ui`.
- `plugin/src/app/tasksSync.js` reads six JSON collections at startup and on vault file changes so the dashboard, Shop and Supplies show the current records.

## Data in the vault

Paths below are relative to `00 System/Data/`. Each JSON file holds records keyed by ID. Its entity owns reads and writes.

| File | Entity | Contents |
|---|---|---|
| `cycle.json` | cycle | Dated starts and ends. The period length is stored separately in `config.json` under `cycle.period`. |
| `weight.json` | weight | One measurement per date, in kilograms. |
| `rewards.json` | shop | Rewards and their current prices in gold. |
| `purchases.json` | shop | Purchases with the date, name and price at the time of purchase. |
| `goals.json` | goal | Goals keyed by the same ID used in task records, with weekdays or a weekly target and a reminder time. |
| `Market/list.json` | product | Open and completed shopping entries. Each refers to a product in `Market/items.json` and may carry ingredient quantities for recipes. |

`Tasks/Master.md` keeps the Tasks plugin's lines. The bank statement importer writes Markdown in `Finance/Ledger/`. Journals and collection documents are also Markdown.

## Finding the owner

Paths below are relative to `plugin/src/`. The table lists layers from top to bottom. Import from lower layers through the slice's public `index.js`, for example `#/entities/task/index.js`. Inside a slice use relative paths. Review imports between slices on the same layer as errors. In `shared`, import UI components and library files directly. Use the public entries for config, host and vault.

| Segment | What belongs here |
|---|---|
| `model/` | Direct files define classes for things, with singular class and file names (for example, `CycleLog` in `cycleLog.js`). A stored record extends `Record`; a timer or calendar view can be a plain class. Group projections with a common input on the class. A store owns current state that callers can read between calls. Keep it in `model/store/<slice>.js` (for example, `entities/cycle/model/store/cycle.js`), alongside `model/repository/`. Use named modules in both folders. |
| `model/repository/` | Access to one vault file or file collection. Pass plain records to its writes. |
| `contract/` | A contract may be a module of schemas and functions. Describe input and file formats in YAML using JSON Schema. The build compiles the schemas into JavaScript validators with Ajv. Contract functions prepare stored values and check rules that depend on other records. The caller gets the checked value or a problem to show. |
| `operation/` | The data owner saves changes, checks fresh records, reports errors and implements undo. An entity owns its records. Pages and widgets own writes used only for their own data, such as the Projects journal. |
| `scenario/` | A feature coordinates steps shared across screens. A page coordinates its own flow, such as deleting a project, its journal entries and an unused cover. Scenarios call the owners’ operations. |
| `lib/` | Plain functions used by the slice, such as the Finance page’s report loader. |
| `ui/` | Vue pages, cards, windows and their controls. Dashboard places 12 card components. Each card declares its loader and subscriptions on `UiWidget` and supplies its body and optional title action through slots. |

`app/tab/` mounts the pages. `shared/` holds the UI kit, styles, configuration and generic Obsidian and vault access. A slice keeps data and operations at their only place of use. Move them to a shared owner when a second consumer needs them.

`npm run lint` runs Steiger with `plugin/steiger.config.js`. The single-consumer rule warns across all layers so imports from widgets still count. Ten dashboard widget slices intentionally have one consumer. They own the views and reload rules for their cards. These slices are `cycle`, `daily-note`, `finance`, `goals`, `market`, `pomodoro`, `quests`, `savings`, `weight` and `xp`. Review additional warnings against the ownership rule.
