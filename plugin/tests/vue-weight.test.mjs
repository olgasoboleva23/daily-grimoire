import "./stubs/dom.mjs";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { useWeightStore, readJournals } from "#/entities/weight/index.js";
import { JOURNALS_JSON, WEIGHT_JSON } from "#/shared/config/index.js";

const weightStore = useWeightStore();

let mount, nextTick, WeightCard;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-05" });
  window.renderChart = async () => ({ destroy() {} });   // the Charts plugin
  ({ mount } = await import("@vue/test-utils"));
  ({ nextTick } = await import("vue"));
  WeightCard = (await import("#/widgets/weight/ui/index.vue")).default;
});

const SKIN = "j1", GUT = "j2";
const today = "2026-11-05";
const journals = [
  { id: SKIN, lag: 0, name: "Skin", reasons: ["🍰 sweets", "😴 sleep"], entries: new Map() },
  { id: GUT, lag: 0, name: "Gut", reasons: ["🥛 milk"], entries: new Map() },
];
const journalFile = (entries = {}) => ({
  [JOURNALS_JSON]: JSON.stringify(Object.fromEntries(journals.map(({ id, ...journal }) =>
    [id, { ...journal, entries: entries[id] ?? {} }]))),
});
const savedJournals = files => JSON.parse(files[JOURNALS_JSON]);
beforeEach(() => { weightStore.entries = [
  { date: "2026-10-28", kg: 60.2 }, { date: "2026-11-04", kg: 59.7 },
]; });
const mountWeight = (props = {}) => mount(WeightCard, { props: { journals, today, day: today, ...props } });

test("Weight: the last value and the change; typing a weight and Save logs it in weight.json, the field clears", async () => {
  const { files } = vault({ [WEIGHT_JSON]: JSON.stringify({ w1: { date: "2026-11-04", kg: 59.7 } }) });
  const w = mountWeight();
  assert.equal(w.find(".ui-weight__now").text(), "59.7 kg");
  assert.equal(w.find(".ui-weight__delta").text(), "-0.5 vs week ago");
  await w.find("input").setValue("60.2");
  await w.find("form").trigger("submit");
  await nextTick(); await nextTick();
  assert.deepEqual(JSON.parse(files[WEIGHT_JSON]), { w1: { date: "2026-11-04", kg: 59.7 }, w2: { date: "2026-11-05", kg: 60.2 } });
  assert.equal(w.find("input").element.value, "");
});

test("two dashboard weight cards follow the same measurements and keep their own draft", async () => {
  vault();
  const first = mountWeight(), second = mountWeight();
  try {
    await first.get("input").setValue("62");
    weightStore.entries = [{ date: today, kg: 61 }];
    await nextTick();
    for (const card of [first, second]) assert.equal(card.get(".ui-weight__now").text(), "61 kg");
    assert.equal(first.get("input").element.value, "62");
    assert.equal(second.get("input").element.value, "");
  } finally { first.unmount(); second.unmount(); }
});

test("Weight: the journal's pill shows it, a select under it picks another; a level saves the day at once, a reason too", async () => {
  const { files, local } = vault(journalFile());
  const w = mountWeight();

  assert.equal(w.find("select.ui-weight__journal").exists(), false);   // weight shown: no select
  await w.findAll(".ui-weight__modes button")[1].trigger("click");
  const pill = w.find("select.ui-weight__journal");

  assert.deepEqual(pill.findAll("option").map(o => o.text()), ["Skin", "Gut"]);
  await pill.setValue(GUT); await nextTick();
  assert.equal(local["ui-journal"], GUT);   // this device remembers it
  const [levels, reasons] = w.findAll(".ui-weight__log-row");

  assert.deepEqual(reasons.findAll("button").map(b => b.text()), ["🥛 milk"]);
  await levels.findAll("button")[2].trigger("click"); await nextTick(); await nextTick();
  assert.deepEqual(savedJournals(files)[GUT].entries[today], { level: 2, reasons: [] });
  await reasons.findAll("button")[0].trigger("click"); await nextTick(); await nextTick();
  assert.deepEqual(savedJournals(files)[GUT].entries[today], { level: 2, reasons: ["🥛 milk"] });
  assert.equal(w.find(".ui-weight__log > .ui-btn--pill").exists(), false);   // no Save today
  // a reason with no level yet: nothing written
  await w.find("select.ui-weight__journal").setValue(SKIN); await nextTick();
  await w.findAll(".ui-weight__log-row")[1].findAll("button")[0].trigger("click"); await nextTick();
  assert.deepEqual(savedJournals(files)[SKIN].entries, {});
});

test("switching dashboard days loads each journal entry and saves edits to the selected day", async t => {
  const current = "2026-11-29", previous = "2026-11-28";
  t.mock.method(window, "moment", () => ({ format: () => current }));
  const { files } = vault(journalFile({ [SKIN]: { [current]: { level: 3, reasons: [] } } }));
  const w = mountWeight({ today: current, day: current, journals: await readJournals() });
  try {
    await w.findAll(".ui-weight__modes button")[1].trigger("click");
    await w.get("select.ui-weight__journal").setValue(SKIN);
    const [levels, reasons] = w.findAll(".ui-weight__log-row").map(row => row.findAll("button"));
    const selectedLevel = () => levels.findIndex(button => button.classes().includes("ui-btn--on"));
    assert.equal(selectedLevel(), 3);
    await w.setProps({ day: previous });
    assert.equal(selectedLevel(), -1);
    await levels[0].trigger("click");
    await reasons[0].trigger("click");
    assert.deepEqual(savedJournals(files)[SKIN].entries, {
      [current]: { level: 3, reasons: [] },
      [previous]: { level: 0, reasons: ["🍰 sweets"] },
    });
    await w.setProps({ day: current, journals: await readJournals() });
    assert.equal(selectedLevel(), 3);
    assert.equal(reasons[0].classes().includes("ui-btn--on"), false);
    await w.setProps({ day: previous });
    assert.equal(selectedLevel(), 0);
    assert.ok(reasons[0].classes().includes("ui-btn--on"));
  } finally { w.unmount(); }
});

test("Weight: ＋ after the journal's pill makes a new journal in its window and shows it", async () => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  const { files, local } = vault();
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
    assert.deepEqual(savedJournals(files).j1,
      { name: "Живот", reasons: ["🥛 молоко"], lag: 0, entries: {} });
    assert.equal(local["ui-journal"], "j1");
    await w.setProps({ journals: await readJournals() });
    assert.ok(w.get(".ui-weight__modes").text().includes("Живот"));
  } finally { windows.restore(); }
});

test("Weight: 🗑 by a journal's list asks first, then hides the journal and keeps its history recoverable", async () => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  const { files } = vault(journalFile({ [SKIN]: { [today]: { level: 1, reasons: [] } } }));
  const w = mountWeight();

  try {
    await w.findAll(".ui-weight__modes button")[1].trigger("click");
    await w.find(".ui-weight__delete").trigger("click");
    const no = await windows.next();

    assert.deepEqual(no.props,
      { title: "✦ Delete the journal «Skin»?", lines: [], submit: "Delete" });
    await no.close();
    assert.equal(savedJournals(files)[SKIN].deleted, undefined);
    await w.find(".ui-weight__delete").trigger("click");
    await (await windows.next()).submit();
    assert.deepEqual((await readJournals()).map(log => log.id), [GUT]);
    assert.deepEqual(savedJournals(files)[SKIN].entries[today], { level: 1, reasons: [] });
  } finally { windows.restore(); }
});

test("Weight: the log's picks follow the data: a new day starts empty", async () => {
  const entry = { date: today, level: 1, reasons: [] };
  const withEntry = value => [{ ...journals[0], entries: new Map([[today, value]]) }];

  vault(journalFile());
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

test("Weight: the list opens the full dated journal history", async () => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  vault(journalFile({ [SKIN]: {
    [today]: { level: 2, reasons: ["🍰 sweets"] },
    "2026-09-01": { level: 0, reasons: [] },
  } }));
  const w = mountWeight({ journals: await readJournals() });

  try {
    await w.findAll(".ui-weight__modes button")[1].trigger("click");
    await w.get("select.ui-weight__journal").setValue(SKIN);
    await w.get(".ui-weight__list").trigger("click");
    const history = await windows.next();
    assert.equal(history.props.title, "Skin");
    assert.deepEqual(history.props.entries, [
      { date: "2026-09-01", value: "0" },
      { date: today, value: "2 · 🍰 sweets" },
    ]);
    await history.close();
  } finally { windows.restore(); w.unmount(); }
});

test("Weight: what's typed while the save writes stays in the field; the saved one clears", async () => {
  const { files, app } = vault({ [WEIGHT_JSON]: JSON.stringify({ w1: { date: "2026-11-04", kg: 59.7 } }) });
  const w = mountWeight();
  const process = app.vault.process;
  let release;

  app.vault.process = (f, fn) => new Promise(r => { release = () => r(process(f, fn)); });
  await w.find("input").setValue("60.2");
  await w.find("form").trigger("submit");
  await w.find("input").setValue("60.4");   // typed while it writes
  release(); await new Promise(r => setTimeout(r)); await nextTick();
  assert.equal(w.find("input").element.value, "60.4");
});
