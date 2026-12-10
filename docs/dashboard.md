[← Docs](index.md)

# 🖥 Dashboard

Use the date field or ‹ › at the top of the dashboard to review a day. **today** returns to the current date and follows it past midnight. **✦ Open** (✦ on the phone) opens that day’s daily note. The speaker button controls plugin sounds. A pink ✦ appears while the dashboard refreshes after a data change.

The dashboard and calendar stay mounted when switching pages inside the [Daily Grimoire tab](#the-daily-grimoire-tab). The dashboard layout lives in `plugin/src/pages/dashboard/ui/index.vue`.

![Dashboard in an earlier release](images/dashboard.webp)

*Dashboard in an earlier release.*

| Card | What it shows |
|---|---|
| **Level** | Level and total XP through the selected date, progress to the next level, today’s health (HP) and cycle-based mana (MP) when available |
| **Pomodoro** | 25-minute focus sessions and five-minute breaks. Meditation sessions (10 minutes by default) are counted separately. Use ⚙ to change durations or choose silence, Pad, Bells or Harp for meditation. Meditation music fades before the final chime. On desktop and phone, the full card’s three buttons or the compact title select Pomodoro, Meditation or Player. The same ⚙ also selects a radio station or saved YouTube video and its volume. To add a station, choose **Радио → Станция → ＋ Добавить станцию**, enter its name and direct HTTP or HTTPS audio stream URL, then press **Save**. **Удалить** removes a saved YouTube link or any radio station when you press **Save**. The default stations can also be edited. The next item is selected, or the previous one if you removed the last in the list. Removing the only entry in the active list sets the source to **Выкл**. Focus follows the timer and breaks pause playback. Player works independently. On macOS, starting YouTube with **▶** opens a separate window and minimizes it to the Dock as soon as the video plays. Click its Dock thumbnail to bring it back. Closing the window stops the video. Press **▶** again to reopen it from the last position. On other systems, YouTube appears below the card and pauses when hidden. The timer asks the device to keep the screen on while running |
| **Goals** | Per goal "X of Y this week", Mon–Sun dots, the minimum version |
| **Life Areas** | Radar chart of XP earned per area in the four weeks ending on the selected date |
| **Cycle** | Cycle day and next start forecast. Expand the card and choose **days** for past cycles or **stats** for cycle and period lengths. Record a start with **started today** or choose **Завершить месячные** and select the last day with bleeding. The suggested date is two days ago, bounded by the recorded start. To correct a saved start or end, open **dates**, choose its pencil, and save the new date |
| **Weight** | Last 30 days chart, change vs a week ago, a field to log today's weight; the second pill shows a free journal (`00 System/Data/journals.json`, a level 0–3 a day and its reasons; with more than one, a select under the pills picks it; **✦ list** opens its history): the level and reasons are shown and saved for the date selected at the top of the dashboard |
| **XP Today** | XP earned on the selected day, its activity level, comparison with the seven-day average and a heatmap for the selected month |
| **Quests** | Open tasks due on the selected day, followed by tasks completed that day. Each group is sorted by time of day, then area and task name |
| **Celestial Market** | Pending shopping items grouped by category |
| **Finance** | The month's totals and the savings jars |

## The Daily Grimoire tab

One tab holds all of Daily Grimoire. The ✨ icon on the left or **Daily Grimoire: Open** (Cmd+P) opens it, pinned, or reveals it if it is already open. Inside it are the pages **Dashboard**, **Calendar**, **Projects**, **Finance**, **Shop**, **Supplies**, **Medication**, **Food** and **Recipes**; the tab remembers the page you were on. Every page is a Vue component of the tab. On desktop a dish opens in a modal in the current tab. To keep two recipes open, use the navigation to open Recipes in another Daily Grimoire tab and choose a dish in each. When you switch tabs or split them side by side, each keeps its own recipe open. On the phone the modal is full screen.

- **Desktop.** The vertical menu in the bottom-left corner has three buttons, **✦ Dashboard**, **🗓 Calendar** and **⋯ Other**. Hover or move keyboard focus to the menu to see their names. **Other** opens a drawer from the left with the seven remaining pages. Choose a row to switch pages, or its ↗ to open a new tab. **⚙ Settings** is the last row.
- **Phone.** The same three buttons form the bottom bar. **Other** opens a sheet of page icons and Settings.
- **A page in a new tab:** Cmd-click a page, or its ↗, opens it in a new Daily Grimoire tab that is not pinned.
- **Back / Forward** walk the pages you visited in the tab, not the notes.
- **Links.** Ordinary notes open in a new tab. Links to `02 Areas/Finance.md` and `00 System/Data/Supplies.md` open their Daily Grimoire pages.

**Food** (the food journal): a week, a row a day: what was eaten with its marks, the marks counted, each free journal's level after its lag, 💊 a course on that day, a note; ＋ a fuzzy search of the foods or a new one, ✎ a food, ⚙ the marks.

## 🎮 XP & Levels

Completing a task awards XP and gold by its difficulty (the `difficulty` of its record in `tasks.json`). The defaults below; **⚙ Settings** (the last row of the Daily Grimoire tab's drawer, or **Daily Grimoire: Settings**) changes them, the areas, XP Today's thresholds (SPARK 10 / GLOW 20 / AURA 30) and the level cost, saved in `00 System/Data/config.json`:

| Difficulty | XP | Gold |
|---|---|---|
| ⭐ `easy` | 5 | 2 |
| ⭐⭐ `medium` | 10 | 5 |
| ⭐⭐⭐ `hard` | 20 | 10 |
| ⭐⭐⭐⭐ `epic` | 50 | 25 |
| No XP `none` | 0 (fixed) | 0 (configurable) |

Choose **No XP (0 XP)** in a task’s Difficulty field for activities that should not earn experience. These tasks never change HP, whether completed or overdue. Gold is configured separately in the **No XP** row of Settings; its default is zero. This applies to the selected task, not its whole life area.

Level `n` costs `100 + (n-1) × 25` XP (base and step in ⚙ Settings).

## Life areas

The default areas; in ⚙ Settings each has a key (what a task's record says), an icon, a name, a radar name and a colour (the calendar's stripe and balance bar). A changed key with ☑ **Apply** moves its tasks to the new key; an area that still has tasks can't be removed.

| Area | Key | Radar name |
|---|---|---|
| 🌺 Body | `body` | Vitality |
| 🔮 Mind | `mind` | Knowledge |
| 💎 Wealth | `wealth` | Resources |
| 🏰 Base | `base` | Sanctuary |
| 🌠 Occasions | `occasions` | Memory |
| 🌙 Rest | `rest` | Serenity |

A task whose area isn't in the list (an old one) shows no icon or colour and counts for no area.

---

## 🛍 Shop

Gold from tasks buys rewards. Open Shop to see the balance, add a reward with ＋, or edit its name and cost with the pencil. Click an affordable reward to buy it. The available rewards live in `00 System/Data/rewards.json`. Each purchase keeps the name and price paid in `purchases.json`, including purchases made with **Daily Grimoire: Buy reward**.

## 🌌 Celestial Market

The Market card shows open entries from `00 System/Data/Market/list.json`. Each entry refers to its product in `Market/items.json`, which supplies its current name and category. Ticking an item dates the purchase and clears it from the open list. Its history and Supplies estimates follow the product ID through a rename. The add/search window also finds catalog items never bought. Adding an already-open product keeps one open entry. Use the pencil on a shopping row to edit the catalog item. The card also links to purchase history and Supplies.

Categories: 🌿 Harvest `#food`, 🌸 Bloom `#care`, 🐾 Familiar `#pet`, 🏰 Sanctuary `#home`, ✨ Vitality `#health`; untagged items land in ✦ Other.

## 🎯 Goals

Add or edit a goal on the Goals card. In **Задачи цели**, choose tasks by name or remove a link, then save. A task already assigned to another goal shows that goal’s name. To move it, unlink it there first. Past completions count toward the task’s currently linked goal. The goal's key connects it to tasks. For example, a task with `"goal": "stretch"` counts toward the `stretch` record in `00 System/Data/goals.json`:

```json
{
  "stretch": {
    "name": "Stretching",
    "days": [2, 4, 6],
    "min": "5 minutes on the mat",
    "plan": "when I shut the laptop in the evening, I roll out the mat",
    "remind": "18:00"
  }
}
```

- Days are numbered Monday (1) through Sunday (7). A goal without fixed days can have a weekly count, for example `"days": null, "perWeek": 4`. A completed task counts on its completion date.
- A missed goal task stays on its day: the calendar's **Missed?** lists it, to tick it for that day or move it to today.

## 📝 Daily Note

Use **✦ Open** on the dashboard to open or create the selected day’s note. New notes contain a free-text Notes section and an XP Log. The template is `daily` in `plugin/src/entities/doc/contract/kind.js`.
