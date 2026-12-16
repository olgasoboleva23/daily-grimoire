
import { fixtureCatalog, fixtureItem, fixtureOccurrences } from "./stubs/task-data.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { weekOf } from "#/shared/lib/dates.js";
import { Task } from "#/entities/task/index.js";
import { CalendarData } from "#/pages/calendar/model/calendarData.js";
import { fixtureTaskItems } from "./stubs/task-data.mjs";
import { idTask } from "./stubs/idTask.mjs";

// the store's tasks: { status, text, path, line, rec }, from a readable spec (idTask)
let n = 0;
const task = (status, spec) => fixtureItem({ status, ...idTask(spec), path: "Tasks/Master.md", line: n++ });
// a pool record's item
const poolItem = spec => { const { id, rec } = idTask(spec); return fixtureItem({ id, pool: true, rec, path: "tasks.json" }); };
const texts = list => list.map(t => t.text);
const TODAY = "2026-10-28";   // a Wednesday
const AREAS = ["body", "mind", "base"];
const calendar = source => new CalendarData({ ...source, catalog: fixtureCatalog(source) });
const data = (tasks, { poolLines = [], days = weekOf(TODAY) } = {}) => calendar({ tasks, poolLines, days, today: TODAY, areaOrder: AREAS });

test("days: open on their date, done on their ✅ date, 🔁 repeats faded in the future only", () => {
  const m = data([   // the week 26.10 … 01.11
    task(" ", "#area/body walk [due:: 2026-10-30]"),
    task("x", "#area/mind read [completion:: 2026-10-27]"),
    task(" ", "#area/body stretch [repeat:: every day] [due:: 2026-10-28]"),
    task(" ", "#area/base call bank [due:: 2026-10-20]"),          // overdue: not on the days
    task(" ", "#area/base plan trip"),                        // no date: the backlog
    task(" ", "#area/body mask [repeat:: every 3 days when done]"),   // paused regular: neither
    task("-", "#area/body stretch [repeat:: every day] [due:: 2026-10-26] [cancelled:: 2026-10-26]"),
  ]);
  assert.deepEqual(m.byDay["2026-10-30"].map(e => [e.t.text, e.kind]), [["walk", "open"], ["stretch", "ghost"]]);
  assert.deepEqual(m.byDay["2026-10-27"].map(e => [e.t.text, e.kind]), [["read", "done"]]);
  assert.deepEqual(m.byDay["2026-10-28"].map(e => [e.t.text, e.kind]), [["stretch", "open"]]);   // no ghost today
  assert.equal(m.byDay["2026-10-20"], undefined);
  assert.ok(!Object.values(m.byDay).flat().some(e => e.t.text === "call bank"));
  assert.deepEqual(texts(m.backlog), ["plan trip"]);
  assert.deepEqual(texts(m.regulars), ["stretch", "mask"]);
  assert.deepEqual([...m.doneBy.keys()], [m.byDay["2026-10-27"][0].t.taskId]);   // by id
  assert.deepEqual([...m.skipsBy.keys()], [m.regulars[0].id]);
});

test("the original planned day counts a missed occurrence both before and after moving it", () => {
  const done = task("x", "tea [completion:: 2026-10-26]");
  const old = "[due:: 2026-10-26]";
  const before = data([done, task(" ", "walk " + old)]);
  const after = data([done, task("-", "walk " + old + " [cancelled:: 2026-10-28]"),
    task(" ", "walk [due:: 2026-10-29]")]);
  for (const model of [before, after]) {
    assert.deepEqual(model.dayProgress("2026-10-26"), { done: 1, planned: 2 });
    assert.equal(model.dayProgress(TODAY).planned, 0);
  }
  assert.equal(after.dayProgress("2026-10-29").planned, 1);
  assert.deepEqual(after.byDay["2026-10-26"].map(e => e.kind), ["done", "skipped"]);
  assert.equal(after.missed.length, 0);
});

test("a day lists open, then repeats, then done", () => {
  const m = data([
    task("x", "tea [completion:: 2026-10-29]"),
    task(" ", "yoga [repeat:: every day] [due:: 2026-10-28]"),
    task(" ", "post letter [due:: 2026-10-29]"),
  ]);
  assert.deepEqual(m.dayProgress("2026-10-29"), { done: 1, planned: 2 });
  assert.deepEqual(m.dayProgress("2026-10-26"), { done: 0, planned: 0 });
  assert.deepEqual(m.byDay["2026-10-29"].map(e => e.kind), ["open", "ghost", "done"]);
});

test("a day's load counts its repeats too: done, all, difficulty stars", () => {
  const m = data([
    task("x", "#⭐easy tea [completion:: 2026-10-29]"),
    task(" ", "#⭐medium yoga [repeat:: every day] [due:: 2026-10-28]"),
    task(" ", "#⭐hard post letter [due:: 2026-10-29]"),
  ]);
  assert.deepEqual(m.dayLoad("2026-10-29"), { done: 1, total: 3, stars: 6 });
  assert.deepEqual(m.dayLoad("2026-10-26"), { done: 0, total: 0, stars: 0 });
});

test("day totals and hidden counts include the children of a group once", () => {
  const today = "2026-10-28", friday = "2026-10-30", sunday = "2026-11-01";
  const records = new Map([[1, { subtasks: [2, 3] }],
    [2, { difficulty: "easy", area: "body" }], [3, { difficulty: "medium", area: "body" }]]);
  const lines = [
    `- [x] 1 [due:: ${today}] [completion:: ${today}]`,
    `    - [x] 2 [due:: ${today}] [completion:: ${today}]`,
    `    - [x] 3 [due:: ${today}] [completion:: ${today}]`,
    `- [-] 1 [due:: ${friday}] [cancelled:: ${friday}]`,
    `    - [x] 2 [due:: ${friday}] [completion:: ${friday}]`,
    `    - [-] 3 [due:: ${friday}] [cancelled:: ${friday}]`,
    `- [ ] 3 [due:: ${sunday}]`,
  ];
  const tasks = fixtureOccurrences(fixtureTaskItems("Master.md", lines.join("\n")), records);
  const model = data(tasks);
  const shown = { done: false, skipped: false, repeats: true };

  assert.deepEqual(model.dayProgress(today), { done: 2, planned: 2 });
  assert.deepEqual(model.dayLoad(today), { done: 2, total: 2, stars: 3 });
  assert.deepEqual(model.dayParts(today, shown).done.map(e => e.t.taskId), [2, 3]);
  assert.deepEqual(model.dayProgress(friday), { done: 1, planned: 2 });
  assert.deepEqual(model.dayParts(friday, shown).skipped.map(e => e.t.taskId), [3]);
  assert.deepEqual(model.dayProgress(sunday), { done: 0, planned: 1 });
  assert.deepEqual(model.dayParts(today, { ...shown, done: true }).groups[0].rows.map(e => e.t.taskId),
    [1, 2, 3]);
});

test("pool records become pool items with their own Task", () => {
  const item = poolItem("#⭐easy #area/base take out trash");
  const m = data([], { poolLines: [item] });
  assert.equal(m.pool.length, 1);
  assert.ok(m.pool[0].isPool);
  assert.equal(m.pool[0].text, "take out trash");
  assert.equal(m.pool[0].area, "base");
  assert.equal(m.pool[0].id, item.id);
  assert.ok(m.all.includes(m.pool[0]));   // a data-task key finds pool items too
});

test("missed: open tasks whose day has passed, the latest first", () => {
  const m = data([
    task(" ", "a [due:: 2026-10-20]"), task(" ", "b [due:: 2026-10-27]"), task(" ", "c [due:: 2026-10-28]"),
    task("x", "d [due:: 2026-10-21] [completion:: 2026-10-21]"), task(" ", "e"),
  ]);
  assert.deepEqual(texts(m.missed), ["b", "a"]);
});

test("No date: group tasks by area", () => {
  const m = data([
    task(" ", "#area/mind learn"),
    task(" ", "#area/body run"),
    task(" ", "#area/body swim"),
    task(" ", "#area/other tidy"),
  ]);
  assert.deepEqual(texts(m.backlog), ["run", "swim", "learn", "tidy"]);
});

test("Pool: by area, then the longest since last done (never done first)", () => {
  const m = data([task("x", "dust [completion:: 2026-10-01]"), task("x", "vacuum [completion:: 2026-09-01]")], { days: [TODAY], poolLines: [
    poolItem("#area/base dust"), poolItem("#area/base vacuum"),
    poolItem("#area/base wash windows"), poolItem("#area/body run"),
  ] });
  assert.deepEqual(texts(m.pool), ["run", "wash windows", "vacuum", "dust"]);
});

test("Regulars: by area, dated before paused, the most overdue first; birthdays go to Ahead", () => {
  const regulars = data([
    task("x", "floss [completion:: 2026-10-27]"),
    task(" ", "#area/body floss [repeat:: every day] [due:: 2026-10-28]"),
    task(" ", "#area/body mask [repeat:: every week]"),                    // paused
    task(" ", "#area/body stretch [repeat:: every day] [due:: 2026-10-25]"),    // 3 days late
    task(" ", "#area/occasions Ann [repeat:: every year] [due:: 2027-03-02]"),
    task(" ", "#area/occasions Bo [repeat:: every year] [due:: 2026-12-01]"),
  ]).regulars;
  assert.deepEqual(texts(regulars), ["stretch", "floss", "mask"]);
});

test("meta lines", () => {
  const m = data([task("x", "run [completion:: 2026-06-08]"), task("x", "run [completion:: 2026-05-01]"), task("-", "run [cancelled:: 2026-10-01]")]);
  assert.equal(m.backlogMeta(task(" ", "run").task), "done 2× · last Jun 8");
  assert.equal(m.backlogMeta(task(" ", "new thing").task), "");
  assert.equal(m.poolMeta(poolItem("run")), "done 2× · last Jun 8 · 142 d ago");
  assert.equal(m.poolMeta(task(" ", "walk").task), "never done");
  assert.equal(m.regularHistory(task(" ", "run [repeat:: every day]").task), "done 2× · last Jun 8 · skipped 1×");
  assert.equal(data([]).regularHistory(task(" ", "walk [repeat:: every day]").task), "never done");
});

test("a task's key finds the same task again: by its ID, after reordering, never another task", async () => {
  const at = (line, status, spec) => fixtureItem({ status, ...idTask(spec), path: "Tasks/Master.md", line });
  const workout = at(10, " ", "#area/body workout [due:: 2026-10-30]"), skipped = at(11, "-", "#area/body workout [due:: 2026-10-28] [cancelled:: 2026-10-28]");
  const key = workout.sourceKey;
  assert.equal(Task.findBySourceKey(key, [workout, skipped]), workout);
  // inserting another task leaves occurrence IDs stable
  const moved = [at(0, " ", "new thing"), at(10, " ", "#area/body workout [due:: 2026-10-30]"), at(11, "-", "#area/body workout [due:: 2026-10-28] [cancelled:: 2026-10-28]")];
  assert.equal(Task.findBySourceKey(key, moved), moved[1]);                 // the open one, not the skipped one with the same text
  assert.equal(Task.findBySourceKey(skipped.sourceKey, moved), moved[2]);
  // gone (deleted or renamed): nothing, rather than a neighbour
  assert.equal(Task.findBySourceKey(key, [at(15, " ", "#area/body stretch")]), null);
  // a pool item (a record, no line): by its id
  const pool = poolItem("#area/base take out trash");
  assert.equal(Task.findBySourceKey(pool.sourceKey, [new Task(pool.record, pool.id)])?.id, pool.id);
  assert.equal(Task.findBySourceKey(pool.sourceKey, [poolItem("dust")]), null);
  assert.equal(Task.findBySourceKey("nonsense", [workout]), null);
});

test("balance: each area's tasks on the shown days (open + done, no 🔁 ghosts), how many done, in the given order", () => {
  const m = data([
    task(" ", "#⭐easy #area/body walk [due:: 2026-10-30]"),
    task("x", "#⭐⭐medium #area/body gym [completion:: 2026-10-27]"),
    task("x", "#⭐⭐⭐hard #area/mind course [completion:: 2026-10-26]"),
    task(" ", "#⭐easy #area/body stretch [repeat:: every day] [due:: 2026-10-28]"),   // today + ghosts after it
    task("x", "#⭐easy #area/body old [completion:: 2026-10-19]"),                    // last week
  ]);
  assert.deepEqual(m.balance(["body", "mind", "base"]), [
    { area: "body", planned: 3, done: 1 },
    { area: "mind", planned: 1, done: 1 },
    { area: "base", planned: 0, done: 0 },
  ]);
});

test("a day's groups mix one-off and recurring tasks; hidden entries go to one count", () => {
  const m = data([
    task("x", "tea [completion:: 2026-10-28]"),
    task("x", "yoga [repeat:: every day] [completion:: 2026-10-27]"),
    task(" ", "#time/morning walk [repeat:: every day] [due:: 2026-10-28]"),
    task(" ", "#time/morning post letter [due:: 2026-10-28]"),
    task(" ", "#time/evening journal [due:: 2026-10-28]"),
  ], { days: ["2026-10-27", "2026-10-28", "2026-10-29"] });
  const names = es => es.map(e => e.t.text);
  const shown = m.dayParts(TODAY, { repeats: true, done: false });
  assert.deepEqual(shown.groups.map(g => [g.time, names(g.rows)]), [
    ["morning", ["walk", "post letter"]], ["evening", ["journal"]],
  ]);
  assert.deepEqual(names(shown.done), ["tea"]);
  const hidden = m.dayParts(TODAY, { repeats: false, done: false });
  assert.deepEqual(hidden.groups.map(g => names(g.rows)), [["post letter"], ["journal"]]);
  assert.deepEqual(names(hidden.repeats), ["walk"]);
  assert.deepEqual(names(m.dayParts("2026-10-29", { repeats: false }).repeats), ["walk"]);
  const past = m.dayParts("2026-10-27", { repeats: false, done: false });
  assert.deepEqual(names(past.repeats), ["yoga"]);
  assert.deepEqual(past.done, []);
  assert.deepEqual(names(m.dayParts("2026-10-27", { repeats: true, done: false }).done), ["yoga"]);
});

test("Ahead: open dates after this week, ordered by date and area, including recurring tasks", () => {
  const m = data([   // today Wed 28.10, the week ends Sun 01.11
    task(" ", "#area/body walk [due:: 2026-11-01]"),               // this week: the calendar shows it
    task(" ", "#area/mind book [due:: 2026-12-03]"),
    task(" ", "#area/body dentist [due:: 2026-12-03]"),
    task(" ", "#area/body tea [due:: 2026-12-01]"),
    task(" ", "#area/body visa [due:: 2027-02-01]"),
    task(" ", "#area/body gym [repeat:: every month] [due:: 2026-12-01]"),  // a real next date
    task(" ", "#area/occasions Bo [repeat:: every year] [due:: 2026-12-02]"),
    task("x", "#area/body done [completion:: 2026-10-27] [due:: 2026-12-05]"),
  ]);
  assert.deepEqual(texts(m.ahead), ["tea", "gym", "Bo", "dentist", "book", "visa"]);
  const filtered = m.panelLists({ taskStatus: "active", recurrence: "regular", taskArea: "body" }, []);
  assert.deepEqual(texts(filtered.ahead), ["gym"]);
});

test("a day's parts: a nested occurrence stands under its parent on the same day, in its time group", () => {
  const lead = task(" ", "#time/evening треня [repeat:: every week] [due:: 2026-10-28]");
  const after = t => (t.record.parent = lead.id, t);
  const m = data([
    lead,
    task(" ", "#time/evening stretch [repeat:: every day] [due:: 2026-10-28]"),
    after(task(" ", "помыть голову [repeat:: every week] [due:: 2026-10-28]")),
    after(task(" ", "маска [repeat:: every week] [due:: 2026-10-29]")),   // no workout that day: an ordinary task
  ], { days: ["2026-10-28", "2026-10-29"] });
  const shown = { repeats: true, done: true };
  const day = m.dayParts("2026-10-28", shown).groups[0].rows;
  assert.deepEqual(day.map(e => e.t.text), ["треня", "помыть голову", "stretch"]);
  assert.equal(day[1].follows.t.text, "треня");
  const tomorrow = m.dayParts("2026-10-29", shown).groups.flatMap(g => g.rows);
  assert.equal(tomorrow.find(e => e.t.text === "маска").follows, undefined);
});

test("calendarTaskInfo: what a part shows of a task — its key, area, text, label, its sticker as an image, whether it can be skipped; once per draw", async () => {
  const { calendarTaskInfo } = await import("#/pages/calendar/lib/calendar.js");
  const t = fixtureItem({ ...idTask("#⭐easy #area/body stretch ![[fist.webp|28]] [repeat:: every day] [due:: 2026-11-03]"), status: " ", path: "Tasks/Master.md", line: 4 });
  let lookups = 0;
  const app = {
    vault: { getFileByPath: path => (lookups++, { path }), getResourcePath: f => `app://${f.path}` },
  };
  const ctx = { infos: new Map(), settingsStore: { areaIcons: { "body": "🌺" }, areaColors: { body: "#e8609a" } }, actions: { canSkip: () => true } };
  const i = calendarTaskInfo(t, ctx, app);
  assert.deepEqual({ ...i, key: typeof i.key }, { key: "string", steps: [], area: "body", color: "#e8609a", difficulty: "easy", goal: false, text: "stretch", pool: false, label: "🌺 stretch", sticker: "app://Assets/fist.webp", canArchive: true, archived: false, canSkip: true, canPause: true, canUnplan: true, daytime: null });
  assert.equal(calendarTaskInfo(t, ctx, app), i);   // the same object again, no new lookups
  assert.equal(lookups, 1);
});

test("reorder targets are other open roots in the selected time group on this day", () => {
  const a = task(" ", "tea [due:: 2026-10-28]");
  const b = task(" ", "tea [due:: 2026-10-28]");
  const walk = task(" ", "walk #time/morning [repeat:: every day] [due:: 2026-10-28]");
  const read = task(" ", "read #time/evening [due:: 2026-10-28]");
  const done = task("x", "eat [completion:: 2026-10-28]");
  const model = data([a, b, walk, read, done]);

  assert.deepEqual(model.reorderTargets(TODAY, a), [b]);
  assert.deepEqual(model.reorderTargets(TODAY, walk), []);
  assert.equal(model.canReorder(TODAY, walk), true);
  assert.deepEqual(model.reorderTargets(TODAY, walk, "evening"), [read]);
  assert.equal(model.canReorder(TODAY, done), false);
  assert.equal(model.canReorder("2026-10-29", walk), false);
  assert.deepEqual(model.dayParts(TODAY, { repeats: true }, true).groups.map(g => g.time),
    ["morning", "day", "evening", "any"]);
});

test("a day's open tasks go by their record's order, those without one after, in file order", () => {
  const [a, b, c, d] = ["a", "b", "c", "d"].map(x => task(" ", `${x} [due:: 2026-10-28]`));
  b.task.record.position = 0; a.task.record.position = 1;
  assert.deepEqual(texts(data([a, c, b, d]).byDay[TODAY].map(e => e.t)), ["b", "a", "c", "d"]);
});

test("an area filter can promote a child to a root while keeping hidden roots in the order", () => {
  const parent = task(" ", "plan [due:: 2026-10-28]");
  const sub = task(" ", "step #area/body [due:: 2026-10-28]");
  const hidden = task(" ", "walk #time/morning [due:: 2026-10-28]");
  const show = task(" ", "run #area/body #time/morning [due:: 2026-10-28]");
  sub.record.parent = parent.id;
  hidden.task.record.position = 0;
  const tasks = [parent, sub, hidden, show];
  const all = data(tasks);
  const body = calendar({ tasks, days: [TODAY], today: TODAY, area: "body" });

  assert.equal(all.canReorder(TODAY, sub), false);
  assert.equal(body.canReorder(TODAY, sub), true);
  assert.deepEqual(body.reorderTargets(TODAY, sub, "morning", all), [hidden, show]);
});

test("a day's one-offs sort by time and then by their saved order", () => {
  const late = task(" ", "late #time/evening [due:: 2026-10-28]");
  const plain = task(" ", "plain [due:: 2026-10-28]");
  const early = task(" ", "early #time/morning [due:: 2026-10-28]");
  const early2 = task(" ", "early2 #time/morning [due:: 2026-10-28]");
  early2.task.record.position = 0;
  assert.deepEqual(texts(data([late, plain, early, early2]).byDay[TODAY].map(e => e.t)), ["early2", "early", "late", "plain"]);
});

test("an occurrence's time sorts that date and its children, without changing the next repeat", () => {
  const workout = task(" ", "workout #time/morning [repeat:: every day] [due:: 2026-10-28]");
  const run = task(" ", "run #time/morning [due:: 2026-10-28]");
  const tea = task(" ", "tea #time/evening [due:: 2026-10-28]");
  const warmup = task(" ", "warmup [due:: 2026-10-28]");
  warmup.record.parent = workout.id;
  workout.record.daytime = "evening";

  const m = data([workout, warmup, tea, run]);
  const groups = day => m.dayParts(day, { repeats: true }).groups.map(({ time, rows }) =>
    [time, texts(rows.map(e => e.t))]);
  assert.deepEqual(texts(m.byDay[TODAY].map(e => e.t)), ["run", "workout", "warmup", "tea"]);
  assert.deepEqual(groups(TODAY), [["morning", ["run"]], ["evening", ["workout", "warmup", "tea"]]]);
  assert.deepEqual(m.reorderTargets(TODAY, workout), [tea]);
  assert.deepEqual(groups("2026-10-29"), [["morning", ["workout"]]]);
});

test("calendarTaskInfo supplies a daytime mark for one-off cards outside the grouped day", async () => {
  const { calendarTaskInfo } = await import("#/pages/calendar/lib/calendar.js");
  const app = { metadataCache: { getFirstLinkpathDest: () => null }, vault: {} };
  const ctx = { infos: new Map(), settingsStore: { areaIcons: {}, areaColors: {} }, actions: { canSkip: () => false } };
  assert.equal(calendarTaskInfo(task(" ", "tea #time/evening [due:: 2026-10-28]"), ctx, app).daytime, "evening");
  assert.equal(calendarTaskInfo(task(" ", "run #time/evening [repeat:: every day] [due:: 2026-10-28]"), ctx, app).daytime, null);
});

test("bottom tabs list independent tasks while the calendar dates still include project tasks", () => {
  const plan = task(" ", "plan launch"), draft = task(" ", "draft memo [due:: 2026-10-30]");
  const next = task(" ", "launch [due:: 2026-11-10]");
  const routine = task(" ", "review [repeat:: every week] [due:: 2026-10-30]");
  const pool = poolItem("plan launch");
  const m = calendar({
    tasks: [plan, draft, next, routine, task(" ", "buy tape"),
      task(" ", "concert [due:: 2026-11-10]"), task(" ", "walk [repeat:: every day]")],
    poolLines: [pool, poolItem("cook")], days: weekOf(TODAY), today: TODAY,
    inProject: new Set([plan.taskId, draft.taskId, next.taskId, routine.taskId]),
  });
  assert.deepEqual(texts(m.backlog), ["buy tape"]);
  assert.deepEqual(texts(m.ahead), ["concert"]);
  assert.deepEqual(texts(m.regulars), ["walk"]);
  assert.deepEqual(texts(m.pool), ["cook"]);
  assert.deepEqual(m.byDay["2026-10-30"].map(e => e.t.text), ["draft memo", "review"]);
});

test("links spanning three time groups follow the dated root regardless of input order", () => {
  const head = task(" ", `#time/evening workout [due:: ${TODAY}]`);
  const middle = task(" ", `wash [due:: ${TODAY}]`);
  const last = task(" ", `#time/morning dry [due:: ${TODAY}]`);
  middle.record.parent = head.id;
  last.record.parent = middle.id;
  const model = data([last, middle, head]);
  const parts = model.dayParts(TODAY, { repeats: true, done: true });
  assert.deepEqual(parts.groups.map(g => g.time), ["evening"]);
  assert.deepEqual(parts.groups[0].rows.map(row => row.t.taskId), [head.taskId, middle.taskId, last.taskId]);
});

test("a Friday projection shows its children, while Sunday's independent copy has no parent", () => {
  const dates = ["2026-11-13", "2026-11-15", "2026-11-20"];
  const recs = new Map([[1, { name: "Физуха", subtasks: [2, 3] }],
    [2, { name: "Тренировка", area: "body" }], [3, { name: "Помыть голову", position: 1 }]]);
  const lines = ["- [ ] 1 [repeat:: every week on Friday] [due:: 2026-11-13]",
    "    - [ ] 2 [due:: 2026-11-13]", "    - [ ] 3 [due:: 2026-11-13]", "- [ ] 3 [due:: 2026-11-15]"];
  const source = { tasks: fixtureOccurrences(fixtureTaskItems("Master.md", lines.join("\n")), recs),
    records: recs, poolLines: [], days: dates, today: dates[0] };
  const model = calendar(source);
  const body = calendar({ ...source, area: "body" });
  for (const day of [dates[0], dates[2]]) {
    const rows = model.byDay[day];
    assert.deepEqual(body.byDay[day].map(e => e.t.taskId), [2]);
    assert.deepEqual(rows.map(e => e.t.taskId), [1, 2, 3]);
    assert.equal(rows[2].follows, rows[0]);
    assert.equal(model.dayParts(day, { repeats: false }).repeats.length, 2);
    assert.equal(model.dayLoad(day).total, 2);
  }
  assert.equal(model.byDay[dates[1]][0].follows, undefined);
  assert.equal(model.byDay[dates[2]][2].t.task, model.byDay[dates[1]][0].t.task);
  assert.equal(model.dayProgress(dates[2]).planned, 0);
});

test("Training previews advance from the current variant on each projected workout", () => {
  const today = "2026-12-09", friday = "2026-12-11", monday = "2026-12-14";
  const rule = `[repeat:: every week on Monday, Wednesday, Friday when done] [due:: ${today}]`;
  const training = Object.freeze({ name: "Training", variants: ["Legs", "Arms", "Core"], current_variant: "Arms", area: "body" });
  const records = new Map([[1, { name: "Fitness", subtasks: [2] }], [2, training]]);
  const preview = (lines, days) => {
    const tasks = fixtureOccurrences(fixtureTaskItems("Master.md", lines.join("\n")), records);
    const model = calendar({ tasks, records, poolLines: [], today, days, area: "body" });
    return days.map(day => model.byDay[day].map(e => e.t.text));
  };
  for (const lines of [[`- [ ] 2 ${rule}`],
    [`- [ ] 1 ${rule}`, `    - [ ] 2 [due:: ${today}]`, "- [ ] 2"]]) {
    assert.deepEqual(preview(lines, [today, friday, monday]), [["Training · Arms"], ["Training · Core"], ["Training · Legs"]]);
    assert.deepEqual(preview(lines, [monday]), [["Training · Legs"]]);
  }
  for (const status of ["x", "-"]) {
    const lines = [`- [ ] 1 ${rule}`, `    - [${status}] 2 [due:: ${today}]`];
    assert.deepEqual(preview(lines, [friday, monday]), [["Training · Arms"], ["Training · Core"]]);
  }
  // A separate workout before the repeating family's next date also uses a variant.
  const withThursday = [`- [ ] 1 ${rule}`, `    - [x] 2 [due:: ${today}]`,
    "- [ ] 2 [due:: 2026-12-10]"];
  assert.deepEqual(preview(withThursday, [friday, monday]), [["Training · Core"], ["Training · Legs"]]);
});
