import "./stubs/dom.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { applyConfig } from "#/shared/config/index.js";
import { vault } from "./stubs/vault.mjs";
import { Journal, readJournalHistory, readJournalRange } from "#/entities/weight/index.js";
import { testDatabase, seedMeasurements, readMeasurements } from "./stubs/database.mjs";

let mount, flushPromises, nextTick, ref, WeightForm, WeightCard;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-05" });
  window.renderChart = async () => ({ destroy() {} });   // the Charts plugin
  ({ mount, flushPromises } = await import("@vue/test-utils"));
  ({ nextTick, ref } = await import("vue"));
  WeightForm = (await import("#/widgets/weight/ui/index.vue")).default;
  ({ WeightCard } = await import("#/widgets/weight/index.js"));
});

const SKIN = 1, GUT = 2;
const today = "2026-11-05";
const journals = [
  { id: SKIN, lag: 0, name: "Skin", reasons: ["🍰 sweets", "😴 sleep"], entries: new Map() },
  { id: GUT, lag: 0, name: "Gut", reasons: ["🥛 milk"], entries: new Map() },
];
const journalRecords = (entries = {}) => Object.fromEntries(journals.map(({ id, ...journal }) =>
  [id, { ...journal, entries: entries[id] ?? {} }]));
const records = [
  { date: "2026-10-28", kg: 60.2 }, { date: "2026-11-04", kg: 59.7 },
];
const mountWeight = (props = {}) => mount(WeightForm, { props: { records, journals, today, day: today, ...props } });

function dashboardWeight(app, current = today, pending = new Set()) {
  app.workspace.on = () => ({ off() {} });
  const day = ref(current);
  const card = mount(WeightCard, { attachTo: document.body, props: { today: current, day: current },
    global: { provide: { dashboardDate: day, dashboardLoads: pending } } });
  card.element.isShown = () => true;
  return { card, day };
}

test("Weight and journal charts redraw on theme changes without resetting the form", async t => {
  await testDatabase(t);
  t.mock.getter(HTMLElement.prototype, "clientWidth", () => 367);
  const draws = [];
  t.mock.method(window, "renderChart", (config, box) => {
    draws.push(config.type);
    const canvas = box.appendChild(document.createElement("canvas"));
    return { destroy: () => canvas.remove() };
  });
  const w = mountWeight();
  try {
    await w.get("input").setValue("62");
    applyConfig({ theme: "heavenly-delusion" });
    await nextTick();
    assert.deepEqual(draws, ["line", "line"]);
    assert.equal(w.get("input").element.value, "62");

    await w.findAll(".ui-weight__modes button")[1].trigger("click");
    applyConfig({ theme: "winx" });
    await nextTick();
    assert.deepEqual(draws, ["line", "line", "bar", "bar"]);
    assert.equal(w.findAll(".ui-chart canvas").length, 1);
  } finally { w.unmount(); applyConfig(); }
});

test("Weight redraws the new day when its tab returns at the same width between resize reports", async t => {
  const { app } = await testDatabase(t);
  await seedMeasurements({ 1: records[1] });
  let width = 367, deliverResize;
  t.mock.getter(HTMLElement.prototype, "clientWidth", () => width);
  const original = window.ResizeObserver;
  t.after(() => { window.ResizeObserver = original; });
  window.ResizeObserver = class {
    constructor(callback) {
      deliverResize = () => {
        if (this.lastWidth === width) return;
        this.lastWidth = width;
        callback();
      };
    }
    observe() { this.lastWidth = undefined; }
    disconnect() {}
  };
  const dates = [];
  t.mock.method(window, "renderChart", (config, box) => {
    dates.push(config.data.labels.at(-1));
    const canvas = box.appendChild(document.createElement("canvas"));
    return { destroy: () => canvas.remove() };
  });
  const { card } = dashboardWeight(app);
  try {
    await flushPromises();
    deliverResize();
    assert.deepEqual(dates, ["05.11"]);

    width = 0;
    await card.setProps({ today: "2026-11-08", day: "2026-11-08" });
    await flushPromises();
    width = 367;
    deliverResize();
    await flushPromises();

    assert.deepEqual(dates, ["05.11", "08.11"]);
    assert.equal(card.findAll(".ui-chart canvas").length, 1);
  } finally { card.unmount(); }
});

test("Weight: the last value and the change; typing a weight and Save records it and clears the field", async t => {
  await testDatabase(t);
  await seedMeasurements({ 1: records[1] });
  const w = mountWeight();
  assert.equal(w.find(".ui-weight__now").text(), "59.7 kg");
  assert.equal(w.find(".ui-weight__delta").text(), "-0.5 vs week ago");
  await w.find("input").setValue("60.2");
  await w.find("form").trigger("submit");
  await flushPromises();
  assert.deepEqual((await readMeasurements()).weights, { 1: records[1], 2: { date: today, kg: 60.2 } });
  assert.equal(w.find("input").element.value, "");
});

test("two dashboard weight cards follow a saved measurement and keep their own draft", async t => {
  const { app } = await testDatabase(t);
  const { card: first } = dashboardWeight(app), { card: second } = dashboardWeight(app);
  try {
    await flushPromises();
    await first.get("input").setValue("62");
    await second.get("input").setValue("61");
    await second.get("form").trigger("submit");
    await flushPromises();
    for (const card of [first, second]) assert.equal(card.get(".ui-weight__now").text(), "61 kg");
    assert.equal(first.get("input").element.value, "62");
    assert.equal(second.get("input").element.value, "");
  } finally { first.unmount(); second.unmount(); }
});

test("Weight: the journal's pill shows it, a select under it picks another; a level saves the day at once, a reason too", async t => {
  const { local } = await testDatabase(t);
  await seedMeasurements({}, journalRecords());
  const w = mountWeight();

  assert.equal(w.find("select.ui-weight__journal").exists(), false);   // weight shown: no select
  await w.findAll(".ui-weight__modes button")[1].trigger("click");
  const pill = w.find("select.ui-weight__journal");

  assert.deepEqual(pill.findAll("option").map(o => o.text()), ["Skin", "Gut"]);
  await pill.setValue(String(GUT)); await nextTick();
  assert.equal(local["ui-journal"], GUT);   // this device remembers it
  const [levels, reasons] = w.findAll(".ui-weight__log-row");

  assert.deepEqual(reasons.findAll("button").map(b => b.text()), ["🥛 milk"]);
  await levels.findAll("button")[2].trigger("click"); await nextTick(); await nextTick();
  assert.deepEqual((await readMeasurements()).journals[GUT].entries[today], { level: 2, reasons: [] });
  await reasons.findAll("button")[0].trigger("click"); await nextTick(); await nextTick();
  assert.deepEqual((await readMeasurements()).journals[GUT].entries[today], { level: 2, reasons: ["🥛 milk"] });
  assert.equal(w.find(".ui-weight__log > .ui-btn--pill").exists(), false);   // no Save today
  // a reason with no level yet: nothing written
  await w.find("select.ui-weight__journal").setValue(String(SKIN)); await nextTick();
  await w.findAll(".ui-weight__log-row")[1].findAll("button")[0].trigger("click"); await nextTick();
  assert.deepEqual((await readMeasurements()).journals[SKIN].entries, {});
});

test("switching dashboard days loads and edits a journal day outside the chart", async t => {
  const current = "2026-11-29", previous = "2026-09-01";
  t.mock.method(window, "moment", () => ({ format: () => current }));
  const { app } = await testDatabase(t);
  await seedMeasurements({}, journalRecords({ [SKIN]: {
    [current]: { level: 3, reasons: [] }, [previous]: { level: 1, reasons: [] },
  } }));
  const { card, day } = dashboardWeight(app, current);
  const go = async date => {
    day.value = date;
    await card.setProps({ day: date });
    await flushPromises();
  };
  try {
    await flushPromises();
    await card.findAll(".ui-weight__modes button")[1].trigger("click");
    await card.get("select.ui-weight__journal").setValue(String(SKIN));
    const [levels, reasons] = card.findAll(".ui-weight__log-row").map(row => row.findAll("button"));
    const selectedLevel = () => levels.findIndex(button => button.classes().includes("ui-btn--on"));
    assert.equal(selectedLevel(), 3);
    await go(previous);
    assert.equal(selectedLevel(), 1);
    await levels[0].trigger("click");
    await reasons[0].trigger("click");
    await flushPromises();
    assert.deepEqual((await readMeasurements()).journals[SKIN].entries, {
      [current]: { level: 3, reasons: [] },
      [previous]: { level: 0, reasons: ["🍰 sweets"] },
    });
    await go(current);
    assert.equal(selectedLevel(), 3);
    assert.equal(reasons[0].classes().includes("ui-btn--on"), false);
    await go(previous);
    assert.equal(selectedLevel(), 0);
    assert.ok(reasons[0].classes().includes("ui-btn--on"));
  } finally { card.unmount(); }
});

test("a pending dashboard day hides old journal actions and keeps the card draft", async t => {
  const { app } = await testDatabase(t);
  const previous = "2026-11-04";
  await seedMeasurements({}, journalRecords({ [SKIN]: {
    [today]: { level: 3, reasons: [] }, [previous]: { level: 1, reasons: [] },
  } }));
  const pending = new Set();
  const { card } = dashboardWeight(app, today, pending);
  const release = Promise.withResolvers();

  try {
    await flushPromises();
    await card.get("input").setValue("61.5");
    await card.findAll(".ui-weight__modes button")[1].trigger("click");
    await card.get("select.ui-weight__journal").setValue(String(SKIN));
    const waiting = Journal.read(() => release.promise);
    await card.setProps({ day: previous });
    assert.equal(card.find(".ui-weight__log-row button").exists(), false);
    assert.equal(pending.size, 1);

    release.resolve();
    await waiting;
    await flushPromises();
    assert.equal(pending.size, 0);
    const levels = card.findAll(".ui-weight__log-row")[0].findAll("button");
    assert.equal(levels.findIndex(button => button.classes("ui-btn--on")), 1);
    await levels[2].trigger("click");
    await flushPromises();
    assert.deepEqual((await readMeasurements()).journals[SKIN].entries, {
      [today]: { level: 3, reasons: [] }, [previous]: { level: 2, reasons: [] },
    });
    await card.findAll(".ui-weight__modes button")[0].trigger("click");
    assert.equal(card.get("input").element.value, "61.5");
  } finally { release.resolve(); card.unmount(); }
});

test("Weight: ＋ after the journal's pill makes a new journal in its window and shows it", async t => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  const { local } = await testDatabase(t);
  const w = mountWeight({ journals: [] });

  try {
    await w.find(".ui-weight__new").trigger("click");
    const add = await windows.next();

    assert.equal(add.title, "✦ New journal");
    await add.close();
    assert.equal(local["ui-journal"], undefined);   // closed: nothing picked
    await w.find(".ui-weight__new").trigger("click");
    const again = await windows.next();
    const [title, reason] = again.wrapper.findAll(".ui-field-text__input");

    await title.setValue("Живот");
    await reason.setValue("🥛 молоко");
    await again.submit();
    assert.deepEqual((await readMeasurements()).journals[1],
      { name: "Живот", reasons: ["🥛 молоко"], lag: 0, entries: {} });
    assert.equal(local["ui-journal"], 1);
    await w.setProps({ journals: await Journal.read(readJournalRange) });
    assert.ok(w.get(".ui-weight__modes").text().includes("Живот"));
  } finally { windows.restore(); }
});

test("Weight: 🗑 by a journal's list asks first, then hides the journal and keeps its history recoverable", async t => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  await testDatabase(t);
  await seedMeasurements({}, journalRecords({ [SKIN]: { [today]: { level: 1, reasons: [] } } }));
  const w = mountWeight();

  try {
    await w.findAll(".ui-weight__modes button")[1].trigger("click");
    await w.find(".ui-weight__delete").trigger("click");
    const no = await windows.next();

    assert.deepEqual(no.props,
      { title: "✦ Delete the journal «Skin»?", lines: [], submit: "Delete" });
    await no.close();
    assert.equal((await readMeasurements()).journals[SKIN].deleted, undefined);
    await w.find(".ui-weight__delete").trigger("click");
    await (await windows.next()).submit();
    assert.deepEqual((await Journal.read(readJournalRange)).map(log => log.id), [GUT]);
    assert.deepEqual((await readMeasurements()).journals[SKIN].entries[today], { level: 1, reasons: [] });
  } finally { windows.restore(); }
});

test("Weight: the log's picks follow the data: a new day starts empty", async () => {
  const entry = { date: today, level: 1, reasons: [] };
  const withEntry = value => [{ ...journals[0], entries: new Map([[today, value]]) }];

  vault();
  const w = mountWeight({ journals: withEntry(entry) });
  await w.findAll(".ui-weight__modes button")[1].trigger("click"); await nextTick();
  assert.equal(w.find("select.ui-weight__journal").exists(), false);   // one journal: no select
  const on = () => w.findAll(".ui-weight__log-row")[0].findAll("button").findIndex(b => b.classes().includes("ui-btn--on"));

  assert.equal(on(), 1);
  await w.setProps({ journals: withEntry({ ...entry, level: 3 }) });
  assert.equal(on(), 3);
  await w.setProps({ today: "2026-11-06", day: "2026-11-06" });
  assert.equal(on(), -1);
});

test("Weight: journal history edits an older entry by ID and keeps its historical reasons", async t => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  await testDatabase(t);
  await seedMeasurements({}, journalRecords({ [SKIN]: {
    [today]: { level: 2, reasons: ["🍰 sweets"] },
    "2026-09-01": { level: 0, reasons: ["old reason"] },
  } }));
  const before = await readJournalHistory(SKIN);
  const w = mountWeight();

  try {
    await w.findAll(".ui-weight__modes button")[1].trigger("click");
    await w.get("select.ui-weight__journal").setValue(String(SKIN));
    await w.get(".ui-weight__list").trigger("click");
    const history = await windows.next();
    assert.equal(history.title, "Skin");
    const rows = history.wrapper.findAll(".ui-field");
    assert.deepEqual(rows.map(row =>
      [row.get(".setting-item-name").text(), row.get(".ui-field__label").text()]), [
      ["05.11", "2 · 🍰 sweets"], ["01.09", "0 · old reason"],
    ]);

    await rows[1].get("button").trigger("click");
    const editor = await windows.next();
    assert.equal(editor.title, "Skin · 01.09");
    const [levels, reasons] = editor.wrapper.findAll(".ui-field");
    const levelButtons = levels.findAll("button");
    const reasonButtons = reasons.findAll("button");
    assert.deepEqual(levelButtons.map(button => button.text()), ["0", "1", "2", "3"]);
    assert.ok(levelButtons[0].classes().includes("ui-btn--on"));
    assert.deepEqual(reasonButtons.map(button => button.text()), ["🍰 sweets", "😴 sleep", "old reason"]);
    assert.ok(reasonButtons[2].classes().includes("ui-btn--on"));

    await levelButtons[3].trigger("click");
    await reasonButtons[0].trigger("click");
    await editor.submit();
    assert.deepEqual(await readJournalHistory(SKIN), [
      { ...before[0], level: 3, reasons: ["old reason", "🍰 sweets"] },
      before[1],
    ]);
  } finally { windows.restore(); w.unmount(); }
});

test("Weight: what's typed while the save writes stays in the field", async t => {
  const { app } = await testDatabase(t);
  const write = app.vault.modifyBinary;
  const { promise: writing, resolve: started } = Promise.withResolvers();
  const { promise: blocked, resolve: release } = Promise.withResolvers();
  t.mock.method(app.vault, "modifyBinary", async (...args) => {
    started();
    await blocked;
    return write(...args);
  });
  const w = mountWeight();
  await w.find("input").setValue("60.2");
  await w.find("form").trigger("submit");
  await writing;
  await w.find("input").setValue("60.4");
  release();
  await flushPromises();
  assert.equal(w.find("input").element.value, "60.4");
  assert.deepEqual((await readMeasurements()).weights, { 1: { date: today, kg: 60.2 } });
});
