[← Docs](index.md)

# ✅ Tasks and the calendar

## Tasks and commands

The screenshots on this page show an earlier release. The instructions describe the current controls.

![Task window](images/task-window.webp)

Every task has an id (`t12`). `00 System/Data/Tasks/Master.md` holds the Tasks plugin's part, one line per occurrence, in Tasks' **Dataview format** (Settings → Tasks → Task format → Dataview): the id as the text, then the rule and the dates:

```
- [ ] t12 [repeat:: every week on Tuesday, Thursday] [due:: 2026-11-03]
```

Daily Grimoire's part is in `00 System/Data/Tasks/tasks.json`, a record by id: `name`, `difficulty` (easy / medium / hard / epic / none), `area` (an area key: body, mind…), `daytime` (morning / evening), `goal` (a key in `goals.json`, for example `workout`), `sticker`, `subtasks` (ordered IDs of tasks included in each new occurrence), `order` (the place in its day), `pool`, `variants` (names in cycle order), `currVariant` (the upcoming variant). A rename or a new sticker changes only the record: the done lines keep the id, so the history stays. Difficulty and area live in the record too, so changing them recounts the gold and XP of all that task's past done copies (no history of changes is kept). A line whose id has no record shows the id as its name.

```
"t12": { "name": "read a chapter", "difficulty": "medium", "area": "mind", "daytime": "evening", "sticker": "rings.webp" }
```

**Daily Grimoire: New task** (Cmd+P, or **＋ task** in the calendar):

1. Type a new name or pick an existing task. For a new task, choose its difficulty and area. Adding a subtask locks the parent’s difficulty to **No XP** and removes its area. Each child keeps its own area. Removing the last subtask makes both fields editable again. Optionally choose a time of day, sticker or recurring variants. **To pool** saves the task for later. Picking an existing task with a difficulty and area reuses its properties and skips this window.
2. Set the text, recurrence and dates in the Tasks dialog.
3. Saving adds a line at the top of `Master.md` unless **To pool** is selected. Matching names reuse a non-archived record in `tasks.json`.

The pool is the records with `pool: true`: tasks to pick when it's time. Dragging one onto a day makes a line with the same id (there is no `Pool.md`).

**Daily Grimoire: Migrate tasks** is a one-off command for a vault in the old format (`#area/…` tags and 📅 / 🔁 dates in the text, plus `Pool.md`): it gives every task an id (a task and its done copies the same one), writes `tasks.json`, rewrites `Master.md` in the Dataview format and keeps the old notes as `Master (old).md` and `Pool (old).md`. It refuses to run when `tasks.json` or either backup note already exists. Afterwards switch Tasks' format to Dataview.

**Recurring tasks with variants:** one record, for example `t12` named `Training` with `variants: ["Core", "Arms"]` and `currVariant: "Core"`. All occurrences share the same ID, properties, goal and history. The Tasks line contains only its ID and native Tasks fields: `- [ ] t12 [repeat:: every week on Monday, Wednesday, Friday when done] [due:: 2026-11-13]`. Daily Grimoire-specific state belongs in its JSON, not in Tasks lines.

In the open task's Daily Grimoire window, **Variants · in order** takes one name per line; **Next variant** selects `currVariant` (or the first name in the list). Completing through Daily Grimoire lets Tasks generate the next occurrence and advances `currVariant` in a circle. Future calendar previews show the expected sequence if upcoming occurrences are completed as planned, including variants of subtasks. Dates follow the recurrence rule. Skipping does not advance the saved variant; **Undo** restores both the completion and the JSON queue, provided neither changed meanwhile. A failed JSON save rolls back the unchanged log edit. There is no per-completion variant history: completed and skipped tasks show the common task name, regardless of the current variant. Clearing the list disables alternation.

Filtering the lower panel by **Регулярные** shows one **Training · Core ↔ Arms** card, the upcoming variant and date, and the combined history. Choose **Edit** in the task menu for the shared properties and variants, then Tasks’ text and date dialog. Pause and resume retain the current variant. Completion works from Daily Grimoire's dashboard, calendar and task edit window. Direct checkbox changes in raw Markdown are handled by Tasks alone and do not advance Daily Grimoire's queue. Use the row’s **Отменить** while its completion counts down to cancel the step; reopening an old completion does not rewrite the later chain. A second open occurrence of the same task must be resolved before completion can advance the cycle.

**Sync:** `tasks.json` and `Master.md` are two files. A record edit rewrites the whole `tasks.json`, so between syncs the last writer wins for the whole file: one device's record edits since the last sync can be lost. Sync the desktop first, then the phone, before editing there.

| Command (Cmd+P) | What it does |
|---|---|
| **Daily Grimoire: New project** | a project with a name, description, status (Active by default) and optional uploaded cover. The Projects page opens on it |
| **Daily Grimoire: New task** | a new or reused record in `Tasks/tasks.json`, plus a line in `Tasks/Master.md` for a task outside the pool |
| **Daily Grimoire: Settings** | settings for the theme, XP and gold, areas, level thresholds and costs, and recipe types, saved in `00 System/Data/config.json` |
| **Daily Grimoire: New watch item** / **New read item** / **New game** | a note in `03 Resources/Collections/Watchlist` / `Readlist` / `Gamelist` |
| **Daily Grimoire: New recipe** | a note in `03 Resources/Collections/Recipes` |
| **Daily Grimoire: New work task** | a note in `01 Projects/Work/tasks` (another folder: `"workTasks"` in the plugin's `data.json`), named `<next number>_<title in lower case with underscores>` |
| **Daily Grimoire: New medication course** / **Edit medication course** | a course in `00 System/Data/Medication/courses.json`. Enter a start date, medicines, doses, times of day, meal instructions and course days (for example, `1-30, 45-60, 70`, up to day 365, default 1–90). On **Medication**, pick a course to see today's doses, progress and a daily grid. Each dose cycles through ☐ unmarked, ✅ taken and ❌ skipped. Use the pencil to edit the course. Use 🗃️ **В архив** next to the pencil to move the course into the **Архив** tab. Open it there to see its dates, dose marks and notes or choose ↩️ **Вернуть из архива**. |
| **Daily Grimoire: New journal** | a free journal in `00 System/Data/journals.json` with its title, its reasons and the days after a meal its level is looked at on the food page (a rash: 1) |
| **Daily Grimoire: Buy reward** | a dated purchase in `00 System/Data/purchases.json` |
| **Daily Grimoire: New market item** | a catalog item (if new) and an open entry in `00 System/Data/Market/list.json` |

**Daily Grimoire: Menu** (Alt+T in the example vault) lists the available commands. **Open** reveals the app tab. **Reload** reloads the installed build. On the phone, **Update mobile config** applies the [synced configuration](installation.md#-phone). On the desktop Daily Grimoire also sends today's reminders: a goal's task at the goal's time, a task with `HH:MM` in its text 30 minutes before, and a morning summary.

## 📅 Calendar

Open **Calendar** in the desktop menu or phone navigation bar to see tasks by week or month. To open the Daily Grimoire tab itself, click ✨ in the Obsidian ribbon or run **Daily Grimoire: Open**. Obsidian remembers the page, calendar date and view, lower-panel filters and expanded No date list across restarts. Until you pick a date it follows today.

![Calendar](images/calendar.webp)

- **Days** group one-off and recurring tasks by time of day. Morning and evening have a soft illustration in the bottom corner, and tasks without a time use the day's regular background. On desktop, drag within a group to set the order shared across dates. Use **+ Task → Подзадачи → Выбрать задачу…** to find a child by name or type a name and choose **＋ Создать**. A new child is saved with its parent. Cancelling the parent discards the draft. In the lower panel the parent stays in its usual group with the label **составная задача**. Each dated occurrence has its own set of child checkboxes in the calendar. Checking the main task completes its remaining children. Checking the last unfinished child completes the parent when all children are done. When the last child is resolved and one was skipped or moved away, the parent is skipped and the next recurrence starts. A completed child keeps its checkmark. Only the parent needs a repeat rule. The same child can also be scheduled independently. Drag a week task onto another day card to move it, or drag from the lower task panel in Week to choose one of seven day sectors.
- The minus button beside **✓ done** toggles explicitly skipped tasks. Turning it off leaves a minus icon and a count at the bottom of each affected day. Overdue open tasks keep their usual visibility. A hidden skipped repeat counts once under the minus. Each tab remembers the setting.
- Day totals, rings, month dots and hidden-task counts count individual tasks and subtasks. A group heading contributes zero. A completed group with two completed subtasks contributes two completed tasks.
- **🔁 repeats** shows recurring tasks in their groups, including faded previews of future occurrences. When switched off, recurring entries turn into a 🔁 count at the bottom of each day. **✓ done** works the same way for completed tasks. A completed repeat hidden by both switches counts once, under 🔁.
- **Phone week.** Each of the seven date buttons shows completed / planned. Tap a date to open its task list. The **+** on the selected card creates a task with that date as its due date. Tap the diamond beside a task to open its actions in a bottom sheet. Tap outside the sheet to close it. The week arrows keep the selected weekday.
- **Desktop week.** The week has one layout. Today fills the tall octagon on the left, or the first day when viewing another week. The other six days are arranged in two rows of three. Hover over a day or focus its **+** with the keyboard to create a task due that day. Each card scrolls independently and shows completed tasks / total entries and their combined difficulty in stars. The total includes faded repeat previews.
- **Move a task in Week or Month.** Open the diamond **Действия с задачей** beside the task and choose **В календарь**. This opens the month. Today and future dates schedule the task (📅). A past date records it as completed that day (✓). To complete an open repeat this way, enable the Tasks plugin so it can create the next occurrence. If Tasks is off, the calendar prompts you to enable it and keeps the task open. Choose **Отмена** or press Esc to leave without applying.
  - On desktop, hover over a day to preview the incoming task, then click to apply. **Другая дата…** jumps to a date in another month.
  - On the phone, tap dates to compare their tasks. The incoming task appears crossed out on a past date. The bottom bar lets you apply the action to the selected date or choose **Отмена**. Applying or cancelling returns to the previous view.
  - To drag on desktop, drop the task on the destination day. Dragging from **Missed?** or the lower task panel in Week offers the seven days in a fan. The same scheduling and completion rules apply.
- **Missed?** appears when the displayed dates include today and there are overdue open tasks. ✓ completes one on its original day.
- On desktop and mobile, select the **Missed?** heading to review overdue tasks. Its badge shows the task count. On the phone, the groups under **Все задачи**, **Без даты** and **Pool** start folded. Tap a category to see the tasks counted in its heading. **Show all** in **Без даты** expands the available list beyond the first eight tasks.
- Tasks belonging to a project stage appear only in the bottom **Projects** tab, when the project is set to appear there. Scheduled project tasks still appear on their calendar dates regardless of that setting.
- **Lower calendar panel.** **Задачи** offers four quick lists: **Все задачи**, **Без даты**, **Впереди**, and **Pool**. Filter by status, recurrence and area. Changing the quick list keeps the filters. **Проекты** groups eligible project tasks by project and stage. On the phone the filter controls expand under **Фильтры**. For a recurring task in this panel, **Pause** or **Resume** applies immediately. The notification offers **Undo** for eight seconds.
- **Archive and restore.** Choose **В архив всю задачу** in the task menu. The row counts down five seconds before archiving all open copies of that ID. Completion and skip history stay in the calendar data. Choose the **Архивные** status and **Вернуть из архива** to restore. **Выбрать дату** opens the calendar for a single copy. For multiple copies the window shows their previous dates and accepts an optional new date for each. **Поставить дату позже** restores all copies without dates, leaving recurring tasks paused.

  ![Ahead](images/calendar-ahead.webp)
- **On a task:** tap the checkbox once to complete. Use the task menu to edit, skip a recurrence, remove the date, pause, archive or delete. On either device **Отменить** and the remaining seconds appear over the task, keeping the row at its original height. The write starts after five seconds. Cancelling or closing the application before then leaves the data as it was. Archive restoration starts its countdown after the dates have been chosen.
- **Undo in a notification:** placing tasks on dates, scheduling a project task, pausing or resuming from the lower panel, creating and editing save immediately. Undo is available for eight seconds. A new project-stage task also undoes its newly added stage link. Deleting a project stage uses its confirmation window.
- Deleting a task from the calendar removes its line from `Master.md`. Its `tasks.json` record is removed only after the last line with that ID is deleted and Pool, project stages and subtask lists no longer use it. All task statuses count, including completed and skipped.
- Deleting from **Pool** removes the whole record if no line in `Master.md` and neither a project stage nor a subtask list uses that ID. If the ID is still in use, only the Pool flag is cleared.
- **Stickers:** calendar tasks show thumbnails from `00 System/Assets/stickers/`. When creating or editing a desktop task, hover over a sticker or focus it with Tab to see the larger image and its filename. The selected sticker stays enlarged when the pointer leaves the choices.
- **Quests** on the dashboard shows tasks due on the selected day, then those completed that day. The food page has a 🏋 training column: pick one task once under ⚙, ✓ on the days it was done.

## Projects

Choose **Other → Projects** to see projects, each divided into stages with their own tasks. Choose **✦ New project** above the project list or run **Daily Grimoire: New project**. For an optional cover, pick a local image. Uploading it requires Image Converter with a WebP preset and uses Obsidian’s attachment location.

The file is `00 System/Data/Projects/projects.json`, an object by key (`p1`, `p2`…) in display order: `name`, `status` (idea / active / paused / done), `description`, `result`, `notes`, `cover` (a picture path in the vault, or null), optional `links` and `showInCalendar`, and `stages`, each with task IDs, for example `{ "id": "st1", "name": "Dig the beds", "tasks": ["t41", "t42"] }`, referencing `tasks.json`. A project's tasks are ordinary tasks: they live in `Master.md` like the rest and take Tasks' dates and repeats.

- **The list.** Project cards appear in two columns on desktop and one on the phone. Each shows its cover or placeholder, name, status and description. Projects with tasks also show progress and, if one remains, the next open task. Check it off on the card, or click the card to open the project. The status tabs show how many projects match.
- **A project’s page.** Click the status to change it, or **Edit project** to update the name, description, cover or visibility in the calendar’s Projects list. **+ stage** adds a stage. **+ task** creates a task in that stage. Use 📅 on an open task to schedule it for today, tomorrow or a specific date. The page also has a Journal, Links, Result and Notes.
- **The calendar:** a project's task with a date shows on its day like any other. One without a date is not in **No date**: find it on the project’s page, or in the calendar’s **Проекты** tab when the project is set to appear there.
