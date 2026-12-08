import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { MASTER, STICKERS, TASK_RECORDS } from "#/shared/config/index.js";
import { vault } from "./stubs/vault.mjs";

// A task as the calendar draws it (TaskText, TaskRow, TaskCard): draggable, its checkbox, its buttons
let mount, TaskText, TaskRow, TaskCard;
before(async () => {
  ({ mount } = await import("@vue/test-utils"));
  // a component is <Name>.vue, or <Name>/index.vue when it has its own styles
  const load = async n => (await import(`../src/pages/calendar/ui/${n}`)).default;
  ({ TaskText } = await import("#/entities/task/index.js"));
  [TaskRow, TaskCard] = await Promise.all(["TaskRow.vue", "TaskCard/index.vue"].map(load));
});
const info = over => ({ key: "k7", area: "body", difficulty: "medium", text: "walk <fast>", label: "🌺 walk <fast>",
  sticker: "app://x/levi.png", canSkip: false, ...over });
const global = { provide: { calendar: { task: () => null, ctx: { TASKS: {}, view: "week" } } } };
const html = (C, props, bindings = global) => mount(C, { props, global: bindings }).html({ raw: true }).replace(/<!--[^]*?-->/g, "");

async function openActions(component, props, bindings = global) {
  const wrapper = mount(component, { props, global: bindings });
  await wrapper.get(".ui-task__menu").trigger("click");
  const actions = wrapper.get('[role="group"]').html();
  wrapper.unmount();
  return actions;
}

test("TaskText: stars (none without a difficulty), the text, the sticker", () => {
  assert.equal(mount({ components: { TaskText }, template: "<div><TaskText :task='t' /></div>", data: () => ({ t: info() }) })
    .element.innerHTML.replace(/<!--[^]*?-->/g, ""),
    '<span class="tag" data-difficulty="medium" aria-label="difficulty" data-tip="ui-tooltip"></span> walk &lt;fast&gt; ' +
    '<img class="ui-cal__sticker" draggable="false" src="app://x/levi.png" alt="">');
});

test("TaskText: 🌅 / 🌙 before a one-off's label", () => {
  const t = time => mount(TaskText, { props: { task: info({ daytime: time }), withIcon: true } }).text();
  assert.equal(t("morning"), "🌅 🌺 walk <fast>");
  assert.equal(t("evening"), "🌙 🌺 walk <fast>");
  assert.equal(t(null), "🌺 walk <fast>");
});

test("TaskRow: a day's row — checkbox in the week, 🔁 for a repeat, buttons for an open one", async () => {
  const open = html(TaskRow, { task: info({ canSkip: true }), kind: "open", tick: true });
  assert.match(open, /^<div class="ui-cal__task ui-cal__task--open"[^>]* data-area="body"[^>]* draggable="true">/);
  assert.match(open, /<input type="checkbox" class="task-list-item-checkbox" aria-label="done">/);
  assert.match(await openActions(TaskRow, { task: info({ canSkip: true }), kind: "open" }), /aria-label="skip this time"/);
  const ghost = html(TaskRow, { task: info(), kind: "ghost", tick: true });
  assert.match(ghost, /^<div class="ui-cal__task ui-cal__task--ghost"[^>]* data-area="body"><div class="ui-task__content">🔁 <span class="tag"/);
  assert.doesNotMatch(ghost, /checkbox|ui-task__btns|draggable="true"/);
  const month = await openActions(TaskRow, { task: info(), kind: "open", compact: true, tick: true },
    { provide: { calendar: { ctx: { TASKS: {}, view: "month" } } } });
  assert.match(month, /aria-label="В календарь"/);
  const after = html(TaskRow, { task: info(), kind: "open", tick: true, after: true });
  assert.match(after, /<div class="ui-task__content"><span class="ui-cal__after">↳<\/span><input type="checkbox"/);
  // ticking a goal's checkbox plays the goal's sound
  assert.match(html(TaskRow, { task: info({ goal: true }), kind: "open", tick: true }), /<input type="checkbox"[^>]* data-goal="true"/);
});

test("TaskCard: a panel card, its meta line, its buttons (a pool item: pick a date, edit, delete)", async () => {
  const card = html(TaskCard, { task: info({ canSkip: true }), meta: "waiting 3 d" });
  assert.match(card, /<div class="ui-task-card__text ui-task__content"><span class="tag"/);
  assert.match(card, /<div class="ui-task-card__meta ui-task__content">waiting 3 d<\/div>/);
  assert.match(card, /aria-label="Действия с задачей"/);
  const pool = await openActions(TaskCard, { task: info({ pool: true }), meta: "never done" });
  assert.match(pool, /aria-label="В календарь"/);
  assert.match(pool, /aria-label="edit pool task"/);
  assert.doesNotMatch(pool, /skip this time/);
});

test("a compact task shows its full name when its text or the ellipsis cuts the name short", async t => {
  const w = mount(TaskRow, {
    props: { task: info(), kind: "open", compact: true }, attachTo: document.body,
    global: { provide: { calendar: { ctx: { view: "month" } } } },
  });
  const content = w.get(".ui-task__content");
  const label = content.get("span:not(.tag)");
  let width = 60;
  Object.defineProperty(content.element, "clientWidth", { get: () => width });
  Object.defineProperty(content.element, "scrollWidth", { get: () => Math.max(width, 100) });
  t.mock.method(window.HTMLCanvasElement.prototype, "getContext", () => ({
    measureText: () => ({ width: 8 }),
  }));
  content.element.getBoundingClientRect = () => ({ left: 0, right: width });
  label.element.getBoundingClientRect = () => ({ left: 10, right: 80, top: 0, height: 14 });
  try {
    const title = "🌺 walk <fast>";
    for (const [available, expected] of [[60, title], [85, title], [90, null], [110, null]]) {
      width = available;
      await content.trigger("pointerover");
      await new Promise(resolve => setTimeout(resolve, 120));
      assert.equal(document.querySelector(".tooltip")?.textContent ?? null, expected);
      await content.trigger("pointerout");
    }
  } finally { w.unmount(); }
});

test("the calendar pencil opens Edit task, then passes the named line to Tasks", async t => {
  const previousMoment = window.moment;
  window.moment = () => ({ format: () => "2026-11-11" });
  t.after(() => { window.moment = previousMoment; });
  const { testWindows } = await import("./stubs/windows.mjs");
  const { flushPromises } = await import("@vue/test-utils");
  const { taskStore } = await import("#/entities/task/index.js");
  const { makeActions } = await import("#/pages/calendar/ui/actions.js");
  const line = "- [ ] t1 [due:: 2026-11-11]";
  const records = { t1: { name: "Walk", area: "body" } };
  const { app, files } = vault({
    [MASTER]: line, [TASK_RECORDS]: JSON.stringify(records), [`${STICKERS}/leaf.webp`]: "",
  });
  app.vault.getResourcePath = file => `app://x/${file.name}`;
  setMaster(line);
  setTaskRecords(records);
  const asked = [];
  const TASKS = { editTaskLineModal: async l => {
    asked.push(l);
    return "- [ ] Walk outside [due:: 2026-11-12]";
  } };
  app.plugins.plugins["obsidian-tasks-plugin"] = { apiV1: TASKS };
  const ctx = { TASKS };
  const calendar = { task: () => taskStore.tasks[0], ctx, actions: makeActions(ctx) };
  const windows = testWindows();
  const row = mount(TaskRow, {
    props: { task: info(), kind: "open" }, global: { provide: { calendar } },
  });

  try {
    await row.get(".ui-task__menu").trigger("click");
    await row.get("[aria-label^='edit:']").trigger("click");
    await flushPromises();
    assert.equal(windows.all.length, 1);
    const [w] = windows.all;
    assert.equal(w.title, "✦ Edit task");
    const sticker = w.wrapper.get('button[aria-label="leaf.webp"]');
    assert.equal(sticker.get("img").attributes("src"), "app://x/leaf.webp");
    await sticker.trigger("click");
    await w.submit();
    assert.deepEqual(asked, ["- [ ] Walk [due:: 2026-11-11]"]);
    assert.equal(files[MASTER], "- [ ] t1 [due:: 2026-11-12]\n- [-] t1 [due:: 2026-11-11] [cancelled:: 2026-11-11]");
    const stored = JSON.parse(files[TASK_RECORDS]).t1;
    assert.equal(stored.name, "Walk outside");
    assert.equal(stored.sticker, "leaf.webp");
  } finally { windows.restore(); row.unmount(); }
});

test("the Pool pencil opens Name and Save and updates the record directly", async () => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const { flushPromises } = await import("@vue/test-utils");
  const records = { t1: { name: "Water herbs", pool: true } };
  const { files } = vault({ [TASK_RECORDS]: JSON.stringify(records) });
  const { taskStore } = await import("#/entities/task/index.js");
  setTaskRecords(records);
  const calendar = { task: () => taskStore.pool[0], ctx: { TASKS: null } };
  const windows = testWindows();
  const card = mount(TaskCard, {
    props: { task: info({ pool: true }) }, global: { provide: { calendar } },
  });

  try {
    await card.get(".ui-task__menu").trigger("click");
    await card.get('[aria-label="edit pool task"]').trigger("click");
    await flushPromises();
    assert.equal(windows.all.length, 1);
    const [w] = windows.all;
    assert.equal(w.title, "✦ Edit task");
    assert.equal(w.wrapper.get(".ui-window__submit").text(), "Save");
    const name = w.wrapper.get('input[placeholder="name"]');
    assert.equal(name.element.value, "Water herbs");
    await name.setValue("Feed herbs");
    await w.submit();
    assert.equal(JSON.parse(files[TASK_RECORDS]).t1.name, "Feed herbs");
  } finally { windows.restore(); card.unmount(); }
});

test("archiving from a day waits before writing; choosing a restore date leaves it archived until the date is picked", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const { testWindows } = await import("./stubs/windows.mjs");
  const { flushPromises } = await import("@vue/test-utils");
  const { taskStore } = await import("#/entities/task/index.js");
  const { makeActions } = await import("#/pages/calendar/ui/actions.js");
  const line = "- [ ] t1 [repeat:: every week] [due:: 2026-12-04]";
  const history = "- [x] t1 [completion:: 2026-11-27]";
  const records = { t1: { name: "Тренировка", area: "body" } };
  const { files } = vault({ [MASTER]: line + "\n" + history, [TASK_RECORDS]: JSON.stringify(records) });
  setMaster(files[MASTER]);
  setTaskRecords(records);
  const task = taskStore.tasks[0], ctx = { TASKS: null, today: "2026-12-02" };
  const actions = makeActions(ctx);
  const calendar = { task: () => task, ctx, actions };
  const windows = testWindows();
  const row = mount(TaskRow, {
    props: { task: info({ canArchive: true }), kind: "open" }, global: { provide: { calendar } },
  });

  try {
    await row.get(".ui-task__menu").trigger("click");
    const action = row.get('[aria-label="В архив всю задачу"]');
    await action.trigger("click");
    assert.equal(files[MASTER], line + "\n" + history);
    t.mock.timers.tick(5000);
    await flushPromises();
    setTaskRecords(JSON.parse(files[TASK_RECORDS]));
    const [archived] = taskStore.archived;
    assert.equal(archived.id, "t1");
    assert.equal(files[MASTER].trim(), history);
    t.mock.timers.reset();

    let selectDay;
    const pick = { startRestore: (_, callback) => { selectDay = callback; } };
    const closed = actions.restore(archived, pick);
    await (await windows.next()).close();
    await closed;
    assert.equal(selectDay, undefined);
    const pending = actions.restore(archived, pick);
    const dialog = await windows.next();
    assert.equal(dialog.title, "Вернуть из архива");
    await dialog.submit();
    await pending;
    assert.equal(files[MASTER].trim(), history);
    assert.ok(JSON.parse(files[TASK_RECORDS]).t1.archived);
    t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
    await selectDay("2026-12-11");
    t.mock.timers.tick(5000);
    await flushPromises();
    assert.match(files[MASTER], /\[repeat:: every week\].*\[due:: 2026-12-11\]/);
    assert.ok(files[MASTER].includes(history));
  } finally { windows.restore(); row.unmount(); }
});

test("restore shows the previous dates of real copies and returns a date or null for each", async () => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const { openWindow } = await import("#/shared/ui/Window/index.ts");
  const RestoreWindow = (await import("#/pages/calendar/ui/RestoreTaskWindow/index.vue")).default;
  const windows = testWindows();
  const props = { today: "2026-12-02", task: { name: "Тренировка", rec: { archived: [
    "- [ ] t1 [due:: 2026-12-01]", "- [ ] t1 [scheduled:: 2026-12-05]",
  ] } } };
  try {
    for (const later of [true, false]) {
      const result = openWindow(RestoreWindow, props);
      const w = await windows.next();
      assert.match(w.wrapper.text(), /Копия 1.*2026-12-01.*Копия 2.*2026-12-05/);
      await w.submit();
      const dates = w.wrapper.findAll("input[type=date]");
      assert.equal(dates.length, 2);
      await dates[1].setValue("2026-11-29");
      assert.ok(w.wrapper.get(".ui-window__submit").element.disabled);
      await dates[1].setValue("2026-12-07");
      if (later) {
        await w.wrapper.get(".ui-window__buttons .ui-btn").trigger("click");
        assert.equal(await result, "later");
      } else {
        await w.submit();
        assert.deepEqual(await result, [null, "2026-12-07"]);
      }
    }
  } finally { windows.restore(); }
});
