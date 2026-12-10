[← Docs](index.md)

# 🛠 Development

## 🗂 Structure

The plugin lives in `plugin/`. Its [architecture](architecture.md) describes the six source layers, import rules and data ownership.

```
├── 📁 plugin
│   ├── 📁 src                    — app, pages, widgets, features, entities, shared
│   └── 📁 tests                  — node:test suites and tests/obsidian/ snapshot scripts
├── 📁 00 System
│   ├── 📁 Assets                 — sounds, task stickers (stickers/)
│   └── 📁 Data                   — plugin data (paths in plugin/src/shared/config/paths.js)
│                                   Tasks/ (Master.md: the lines, tasks.json: Daily Grimoire's fields by id), goals.json, Finance/ (Ledger/, rules.json),
│                                   rewards.json, purchases.json, Market/ (items.json: the catalog, list.json: open entries and purchases),
│                                   Projects/ (projects.json, notes.json), Food/, Medication/, Supplies.md, cycle.json, weight.json, journals.json, Savings/
├── 📁 02 Areas/Personal/Daily Notes — daily notes (the folder set in Obsidian's Daily notes)
├── 📁 03 Resources/Collections   — Readlist, Gamelist, Watchlist, Recipes (Obsidian Bases)
```

## Build and test

```sh
cd plugin
npm ci
npm test                                   # unit tests
npm run check                              # types (vue-tsc: .ts, .js and .vue)
npm run lint                               # ESLint, Stylelint, Knip, Steiger
WINX_VAULT=/path/to/your/vault npm run dev # build into <vault>/.obsidian/plugins/daily-grimoire on every save
```

After a rebuild run **Daily Grimoire: Reload** (Cmd+P) (the tab loads the new build). `npm run build` makes `plugin/dist/` (`main.js`, `styles.css`, `manifest.json`); a Sass error fails it.

The scripts in `tests/obsidian/` capture computed styles in Obsidian. Use `styles-snapshot.js` for notes, `shadow-snapshot.js` for the visible desktop tab, and `window-snapshot.js` for windows. `compare-snapshots.mjs --no-classes` diffs two such records, to check a style change moved nothing it shouldn't.

## A widget

Dashboard places its cards in `plugin/src/pages/dashboard/ui/index.vue`. A card that reads reactive data imports its stores in its Vue component. Market uses the catalog and shopping list together. Its header action goes in the `button` slot of the shared card.

```vue
<UiCard :title="settingsStore.labels.market" :meta="['scroll']">
  <template #button>
    <UiButton kind="add" class="ui-card__add" title="add item" @click="addMarketItem">+</UiButton>
  </template>
  <!-- The card renders the current shopping rows here. -->
</UiCard>
```

- `shared/ui/UiWidget.vue` loads on mount and handles subscriptions. A card can subscribe to vault paths through `watches` (a trailing slash selects a folder), Dataview through `dataview`, and Vue refs through `stores`. Stale results are discarded. The frame shows a placeholder, offers retry after an error and refreshes a hidden card when it becomes visible. Set `:follows="false"` for a single load. The optional `button` slot accepts any Vue content. A child can inject `retry` to refresh after a write.
- The parts in `plugin/src/shared/ui/` are reusable: `UiButton` with a kind (`round`, `nav`, `pill`, `chip`,
  `toggle`, `text`) and its tooltip (`title`; `tip="pink"` on a blue place), `UiCard`, `UiChart` (a Charts
  plugin chart, destroyed with it), `UiTable` (columns with a key, label, align, class and tip; rows; a cell
  slot; a row's key and class), `UiFieldText` (a text field: `field`, or `inline` in a table's row), `UiCheckbox`
  (a box with a mark ☐ / ✅ / ❌ and its sound; `static` for a legend), `UiEmpty` / `UiMissing` /
  `UiFailed`, `UiNoteLink`, `UiGroupHeader`, `UiAddForm`.
- `<UiIcon name="done" />` draws the filled check in the surrounding text colour. `<UiIcon name="skipped" />` and `<UiIcon name="overdue" />` both draw a solid outline with a red minus in every theme. Each has its own accessible label.
- `<UiFieldLinks v-model="ids" name="Задачи цели" :label="taskName" :pick="pickTask" />` lists selected records by name. The picker receives the current IDs and returns one ID or a cancellation. Removing a row updates the form draft until Save. In `Search.pick`, the optional final predicate marks unavailable results with `aria-disabled` and keeps the picker open when one is tapped or selected with Enter.
- `<UiFieldChoice grouped label="Источник музыки" v-model="source" :choices="sources" />` joins mutually exclusive buttons into one control. Each choice has a value, a label and an optional icon. Pomodoro uses it for widget mode and audio source.
- `UiTable` pins the column headings with `sticky-header` and the first column with `sticky-first-column`. Either works alone. With `mobile-cards`, a phone shows each row as a card with the first cell as its title and the column labels beside its values. Set a column’s `mobileLabel` when its heading is an icon. The same cell slot supplies the controls in both layouts. Use `<UiFieldText kind="inline" v-model="row.note" />` for text that wraps to the cell width and grows with its contents. In a window's `UiFieldList` table, a text `UiFieldText` wraps automatically.

  ```vue
  <UiTable :columns="columns" :rows="days" sticky-header sticky-first-column />
  <UiTable :columns="columns" :rows="recipes" sticky-header mobile-cards />
  ```

- `UiFoldablePanel` starts folded. Its button shows the title and optional count. Opening it mounts the default slot. The whole heading toggles the panel on desktop and mobile. The count sits in a badge beside a chevron that turns down when expanded. The calendar uses it for task categories and missed tasks.

  ```vue
  <UiFoldablePanel title="Missed?" :count="rows.length">
    <div v-for="row in rows" :key="row.task.key">{{ row.task.text }}</div>
  </UiFoldablePanel>
  ```

- A button with timed confirmation uses UiConfirmButton. For example, the phone calendar’s lower-panel “Pause” or “Resume” action passes a prompt through `TaskAction`. Its slot reads `armed` to show “Confirm” and the second press within three seconds emits `confirm`. `UiDeleteButton` uses the same timing. Calendar row completion, skip and delete use the eight-second countdown described below.
- A hint on hover is the `v-tip` directive (`shared/ui/tooltip.js`), not a component: it asks Obsidian for its tooltip
  (`setTooltip`), which is drawn on the body, so a card's edge or a table's scroll never clips it, and it goes
  on any element (a `th`, a `div`, a button) without a wrapper in the DOM. `v-tip="text"`, `v-tip:bottom`,
  `v-tip="{ text: 'Суп — 600 г\nСалат — 500 г', footer: 'Итого: 1100 г' }"` adds a bold footer below a divider.
  `v-tip.pink` on a blue place (Missed, today); the look is `shared/styles/_tooltip.scss` (`.tooltip.ui-tooltip`).
  No `title` attributes: a button's `title` prop becomes its tooltip and `aria-label`.
- Screen models or an asynchronous loader prepare labels, sums and dates; the template has values, `v-for` with a `:key` and
  `v-if`. A click is `@click` calling an action; what a card only shows (a mode, a fold, a picked level) is the
  component's own state.
- Class names are BEM: `ui-block__element--modifier` (`ui-weight__now`, `ui-cal__day--today`, `ui-btn--on`), one block per `index.scss` next to its component (shared ones in `plugin/src/shared/styles/`); states the code sets are modifiers; layout utilities (`ui-row`, `ui-gap-*`…) are in `plugin/src/shared/styles/_utilities.scss`.
- Two style builds from the same partials (`_context.scss` switches `:root` / `body.is-mobile` to `.ui-view` / `:host([data-mobile])`):
  - `app/styles/main.scss` → `styles.css`, the **document sheet**: only what Obsidian's own windows draw (Vue windows, Search, the tooltip, the syncing badge, their tokens, the file explorer's colours). Cards and pages are not there: the tab draws them (`UiCard` renders the `ui-card` block, styled in the tab's sheet only), no note uses Markdown callouts with our look. Two `!important` are left, both in `_themes.scss`.
  - `app/styles/shadow.scss` → compiled to text and inlined into `main.js`, adopted by the tab's Shadow DOM root. It is in cascade layers: `@layer base, components;` with `tokens` and `utilities` as sublayers of `components` (the `layer` mixin in `_context.scss` puts a partial in its layer), so a later layer wins whatever the selector's weight.
- A page is a component of the tab (see [Dashboard](dashboard.md)); notes are only data.

## The calendar

The calendar is a Vue page of the Daily Grimoire tab (`plugin/src/pages/calendar/ui/index.vue`, containing
`CalendarTab`). Its state (date, view, tab, folds; `pages/calendar/lib/tabState.js`) is Vue's `reactive`, saved
with the layout; the model (`pages/calendar/model/calendarData.js`) is recomputed
when the date, the view or a filter changes, or when a task file does (`shared/vault/vaultSync.js` updates the task store as soon as
it's saved; the calendar needs no Dataview); the parts (`CalendarHeader`,
`CalendarMissed`, `CalendarGrid`, `CalendarPanel`) and the tasks (`TaskRow`, `TaskCard`…) are `.vue` files.
Rows use occurrence keys so two lines for the same task ID can be acted on independently.
`CalendarGrid/WeekGrid.vue` draws the single desktop week. Desktop dragging in `pages/calendar/ui/drag.js` supports reordering within a group, direct drops onto a different day in Week or Month, and a seven-date fan for tasks dragged from the lower panel in Week.
`TaskMenu.vue` opens the diamond menu on both devices. **В календарь** enters the month picker in `CalendarTab/index.vue`. Desktop commits on a date click. On the phone a tap previews the day and a separate button applies it.
`entities/task/ui/pending.js` owns the eight-second delay for row actions. `PendingTask.vue` displays the countdown and cancel control wherever the same occurrence is visible.


## Product name and stable identifiers

The plugin is called **Daily Grimoire**. Settings offers five visual themes: Winx, Winx dark, Gothic, Heavenly Delusion and Dragon Age 2.

The plugin ID is `daily-grimoire`, the installation folder is `.obsidian/plugins/daily-grimoire/`,
and Obsidian command IDs start with `daily-grimoire:`. When moving an existing installation, back up
its config first, move the plugin folder with its `data.json`, and update the enabled-plugin list
and hotkey command IDs. The visible mobile config copy needs the same changes before syncing.

The visible name is read from `manifest.json` by `src/shared/config/name.js` (`APP_NAME`). The repository is
[`daily-grimoire`](https://github.com/olgasoboleva23/daily-grimoire). The theme ids `winx` / `winx-dark`, the data paths and the `WINX_VAULT` development variable
(the build destination) stay. The tab's view type is `ui-app` (class `UiView`, `app/tab/`);
CSS classes are `ui-*`, custom properties `--ui-*`, uikit components `Ui*`.
