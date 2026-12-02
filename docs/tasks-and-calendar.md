[← Docs](index.md)

# ✅ Tasks and the calendar

## Tasks and commands

![Task window](images/task-window.webp)

Every task has an id (`t12`). `00 System/Data/Tasks/Master.md` holds the Tasks plugin's part, one line per task, in Tasks' **Dataview format** (Settings → Tasks → Task format → Dataview): the id as the text, then the rule and the dates:

```
- [ ] t12 [repeat:: every week on Tuesday, Thursday] [due:: 2026-11-03]
```

Daily Grimoire's part is in `00 System/Data/Tasks/tasks.json`, a record by id: `name`, `difficulty` (easy / medium / hard / epic / none), `area` (an area key: body, mind…), `daytime` (morning / evening), `goal` (a key in `goals.json`, for example `workout`), `sticker`, `after` (the task ID it follows, or an array of IDs), `order` (the place in its day), `pool`, `variants` (names in cycle order), `currVariant` (the upcoming variant). A rename or a new sticker changes only the record: the done lines keep the id, so the history stays. Difficulty and area live in the record too, so changing them recounts the gold and XP of all that task's past done copies (no history of changes is kept). A line whose id has no record shows the id as its name.

```
"t12": { "name": "read a chapter", "difficulty": "medium", "area": "mind", "daytime": "evening", "sticker": "rings.webp" }
```

**Daily Grimoire: New task** (Cmd+P, or **＋ task** in the calendar):
1. One window: difficulty and area (both needed), time of day, sticker, variants (a 🔁 task's names in turn, and the next one); or tick **To pool** to keep it only as a record
2. Rule and dates in the Tasks dialog
3. A new id (an existing name reuses its id), a record in `tasks.json`, a line at the top of `Master.md` (none for the pool)

The pool is the records with `pool: true`: tasks to pick when it's time. Dragging one onto a day makes a line with the same id (there is no `Pool.md`).

**Daily Grimoire: Migrate tasks** is a one-off command for a vault in the old format (`#area/…` tags and 📅 / 🔁 dates in the text, plus `Pool.md`): it gives every task an id (a task and its done copies the same one), writes `tasks.json`, rewrites `Master.md` in the Dataview format and keeps the old notes as `Master (old).md` and `Pool (old).md`. It refuses to run when `tasks.json` exists. Afterwards switch Tasks' format to Dataview.

**Recurring tasks with variants:** one record, for example `t12` named `Training` with `variants: ["Core", "Arms"]` and `currVariant: "Core"`. All occurrences share the same ID, properties, goal and history. A following task uses `after: "t12"`, so it follows either variant. The Tasks line contains only its ID and native Tasks fields: `- [ ] t12 [repeat:: every week on Monday, Wednesday, Friday when done] [due:: 2026-11-13]`. Daily Grimoire-specific state belongs in its JSON, not in Tasks lines.

In the open task's Daily Grimoire window, **Variants · in order** takes one name per line; **Next variant** selects `currVariant` (or the first name in the list). Completing through Daily Grimoire lets Tasks generate the next occurrence and advances `currVariant` in a circle. Dates follow the recurrence rule. Skipping does not advance it; **Undo** restores both the completion and the JSON queue, provided neither changed meanwhile. A failed JSON save rolls back the unchanged log edit. There is no per-completion variant history: completed and skipped tasks show the common task name, regardless of the current variant. Clearing the list disables alternation.

Filtering the lower panel by **Регулярные** shows one **Training · Core ↔ Arms** card, the upcoming variant and date, and the combined history. Its pencil opens the common properties and variants, then Tasks' text/date dialog. Pause and resume retain the current variant. Completion works from Daily Grimoire's dashboard, calendar and task edit window. Direct checkbox changes in raw Markdown are handled by Tasks alone and do not advance Daily Grimoire's queue. Use the row’s **Отменить** while its completion counts down to cancel the step; reopening an old completion does not rewrite the later chain. A second open occurrence of the same task must be resolved before completion can advance the cycle.

**Sync:** `tasks.json` and `Master.md` are two files. A record edit rewrites the whole `tasks.json`, so between syncs the last writer wins for the whole file: one device's record edits since the last sync can be lost. Sync the desktop first, then the phone, before editing there.

| Command (Cmd+P) | Creates |
|---|---|
| **Daily Grimoire: New project** | a project in `00 System/Data/Projects/projects.json`: name, description, status (Active by default), an optional cover picked from `03 Resources/Media`; then the Projects page opens on it |
| **Daily Grimoire: New task** | a task: a record in `Tasks/tasks.json` and a line in `Tasks/Master.md` |
| **Daily Grimoire: Settings** | ⚙ the difficulties' XP and gold, the areas, XP Today's thresholds and the level cost, saved in `00 System/Data/config.json` (also the last row of the tab's drawer) |
| **Daily Grimoire: New watch item** / **New read item** / **New game** | a note in `03 Resources/Collections/Watchlist` / `Readlist` / `Gamelist` |
| **Daily Grimoire: New recipe** | a note in `03 Resources/Collections/Recipes` |
| **Daily Grimoire: New work task** | a note in `01 Projects/Work/tasks` (another folder: `"workTasks"` in the plugin's `data.json`), named `<next number>_<title in lower case with underscores>` |
| **Daily Grimoire: New medication course** | for a course of vitamins or medicines: a record in `00 System/Data/Medication/courses.json` (id, start, the medicines (each: name, dose, when (morning / morning and evening / day / evening / any), meal (before / after / before sleep / any), its days as ranges of the course's days: `1-30, 45-60, 70`, up to 365, empty: 1-90; a day outside them is blank in the grid and off the Food page; an unreadable range keeps the window open and says which; an old `days: N` is no longer read), the marks by date and column, the days' notes, an optional notes field). The course shows on the Medication page of the tab: a tab per course, then Приём (today's dose lines, grouped by a time of day and a meal), Курс (the counts and progress, today's doses by time of day as chips, the grid; the ✎ in its title), Заметки (the notes field, drawn as Markdown) and the grid (a day per row up to the last day of the longest range, a note per day); a click on a cell ticks it ☐ → ✅ → ❌ (taken, skipped on purpose, not marked) and writes `courses.json`. **Daily Grimoire: Edit medication course** (or the ✎ on the Курс card) asks which course (a picker; the ✎ already knows it), opens the same window with its values and saves the record: the marks and notes carry over by date and column |
| **Daily Grimoire: New journal** | a free journal in `00 System/Data/Journals`: its title, its reasons (a comma list) and the days after a meal its level is looked at on the food page (a rash: 1) |
| **Daily Grimoire: Buy reward** | a dated purchase in `00 System/Data/purchases.json` |
| **Daily Grimoire: New market item** | a catalog item (if new) and an open entry in `00 System/Data/Market/list.json` |

**Daily Grimoire: Menu** (Alt+T) lists every Daily Grimoire command to pick from. On the desktop Daily Grimoire also sends today's reminders: a goal's task at the goal's time, a task with `HH:MM` in its text 30 minutes before, and a morning summary.

## 📅 Calendar

A page of the Daily Grimoire tab: **Calendar** in its pill, or **Daily Grimoire: Open** (Cmd+P) or the ✨ icon on the left, then the page. The tasks of `00 System/Data/Tasks` on a week or a month. Pin the tab, drag it to a sidebar or a window; it keeps its page, week, tab and unfolded days across restarts (Obsidian saves them with the layout). Until you pick a date it follows today.

![Calendar](images/calendar.webp)

- **Days** group one-off and recurring tasks by time of day. Morning and evening have a soft illustration in the bottom corner, and tasks without a time use the day's regular background. On desktop, dragging within a group saves the order.
- **🔁 repeats** shows recurring tasks in their groups, including faded previews of future occurrences. When switched off, recurring entries turn into a 🔁 count at the bottom of each day. **✓ done** works the same way for completed tasks. A completed repeat hidden by both switches counts once, under 🔁.
- **Phone week.** Each of the seven date buttons shows completed / planned. Tap a date to open its task list. The week arrows keep the selected weekday.
- **Desktop week.** Use the switch below the week to choose seven columns, two columns or two rows. Each compact grid offers separate Saturday and Sunday cards or one shared card. The shared-card options can display each day's tasks in one or two columns. The calendar remembers the selection.
- **Move a task in Week or Month.** Open the task menu and choose **В календарь**. On desktop, hovering a day previews the task and clicking the day applies it. On the phone, tap dates to compare their tasks. The selected day shows the incoming task as a normal row for today or later (📅), or checked and crossed out for a past date (✓). During this choice the bottom navigation is replaced by **Отмена** and a button that applies the action to the displayed date. Both return you to the original view. **Отмена** or Esc returns without writing. When dragging on desktop, every day has one drop target with the same rule.
- **Missed?** lists open tasks whose day has passed: ✓ completes a task on its original day.
- On desktop and mobile, select the **Missed?** heading to review overdue tasks. Its badge shows the task count. On the phone, the groups under **Все задачи**, **Без даты** and **Pool** start folded. Tap a category to see the tasks counted in its heading. **Show all** in **Без даты** expands the available list beyond the first eight tasks.
- Tasks belonging to a project stage appear only in the bottom **Projects** tab, when the project is set to appear there. Scheduled project tasks still appear on their calendar dates regardless of that setting.
- **Lower calendar panel.** **Задачи** offers four quick lists: **Все задачи**, **Без даты**, **Впереди**, and **Pool**. Filter by status, recurrence and area. Changing the quick list keeps the filters. **Проекты** groups eligible project tasks by project and stage. On the phone the filter controls expand under **Фильтры**.
- **Archive and restore.** Choose **В архив всю задачу** in the task menu. The row counts down eight seconds before archiving all open copies of that ID. Completion and skip history stay in the calendar data. Choose the **Архивные** status and **Вернуть из архива** to restore. **Выбрать дату** opens the calendar for a single copy. For multiple copies the window shows their previous dates and accepts an optional new date for each. **Поставить дату позже** restores all copies without dates, leaving recurring tasks paused.

  ![Ahead](images/calendar-ahead.webp)
- **On a task:** tap the checkbox once to complete. Use the task menu to edit, skip a recurrence, remove the date, pause, archive or delete. On either device **Отменить** and the remaining seconds appear over the task, keeping the row at its original height. The write starts after eight seconds. Cancelling or closing the application before then leaves the data as it was. Archive restoration starts its countdown after the dates have been chosen.
- **Undo in a notification:** placing tasks on dates, scheduling a project task, pausing or resuming from the lower panel, creating and editing save immediately. Undo is available for eight seconds. A new project-stage task also undoes its newly added stage link. Deleting a project stage uses its confirmation window.
- Deleting a task from the calendar removes its line from `Master.md`. Its `tasks.json` record is removed only after the last line with that ID is deleted and neither Pool nor a project stage uses it. All task statuses count, including completed and skipped.
- Deleting from **Pool** removes the whole record if no line in `Master.md` and no project stage uses that ID. If either still uses it, only the Pool flag is cleared.
- **Stickers:** calendar tasks show thumbnails from `00 System/Assets/stickers/`. When creating or editing a desktop task, hover over a sticker or focus it with Tab to see the larger image and its filename. The selected sticker stays enlarged when the pointer leaves the choices.
- **Quests** (the dashboard card): today's tasks by life area. The food page has a 🏋 training column: pick one task once under ⚙, ✓ on the days it was done.

## Projects

A page of the Daily Grimoire tab (**Projects** in the drawer). A project is a bigger undertaking cut into stages, each a list of tasks. **Daily Grimoire: New project** (or **✦ New project** in the tab's header) creates one.

The file is `00 System/Data/Projects/projects.json`, an object by key (`p1`, `p2`…) in display order: `name`, `status` (idea / active / paused / done), `description`, `result`, `notes`, `cover` (a picture path in the vault, or null) and `stages`, each `{ "name": "Dig the beds", "tasks": ["t41", "t42"] }`, the task ids from `tasks.json`. A project's tasks are ordinary tasks: they live in `Master.md` like the rest and take Tasks' dates and repeats.

- **The list:** a card per project (cover, status, description, progress, the next open task, which its box ticks), with tabs by status and their counts. A click on a card opens the project.
- **A project's page:** the status (a menu), description, progress, Result and Notes (each edited in a window), and the stages with their tasks; **+ stage** adds one, **+ task** on a stage runs the New task flow and puts the new task there. A task's 📅 puts it on a calendar day (today, tomorrow or a date).
- **The calendar:** a project's task with a date shows on its day like any other. One without a date is not in **No date**: it shows only in the calendar's **Projects** tab (by project, then stage) and on its project's page.
