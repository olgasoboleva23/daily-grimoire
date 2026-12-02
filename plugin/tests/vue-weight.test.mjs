import "./stubs/dom.mjs";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { useWeightStore, readJournals } from "#/entities/weight/index.js";
import { WeightOverview } from "#/widgets/weight/model/weightOverview.js";
import { JOURNALS, WEIGHT_JSON } from "#/shared/config/index.js";

const weightStore = useWeightStore();

let mount, nextTick, WeightCard;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-05" });
  window.renderChart = async () => ({ destroy() {} });   // the Charts plugin
  ({ mount } = await import("@vue/test-utils"));
  ({ nextTick } = await import("vue"));
  WeightCard = (await import("#/widgets/weight/ui/index.vue")).default;
});

const SKIN = `${JOURNALS}/Skin.md`, GUT = `${JOURNALS}/Gut.md`;
const today = "2026-11-05";
const journals = [
  { path: SKIN, name: "Skin", reasons: ["🍰 sweets", "😴 sleep"], entries: new Map() },
  { path: GUT, name: "Gut", reasons: ["🥛 milk"], entries: new Map() },
];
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
  const { files, local } = vault({ [SKIN]: "---\nreasons: []\n---\n", [GUT]: "---\nreasons: []\n---\n" });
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
  assert.equal(files[GUT], "---\nreasons: []\n---\n- 2026-11-05 2\n");
  await reasons.findAll("button")[0].trigger("click"); await nextTick(); await nextTick();
  assert.equal(files[GUT], "---\nreasons: []\n---\n- 2026-11-05 2 🥛 milk\n");
  assert.equal(w.find(".ui-weight__log > .ui-btn--pill").exists(), false);   // no Save today
  // a reason with no level yet: nothing written
  await w.find("select.ui-weight__journal").setValue(SKIN); await nextTick();
  await w.findAll(".ui-weight__log-row")[1].findAll("button")[0].trigger("click"); await nextTick();
  assert.equal(files[SKIN], "---\nreasons: []\n---\n");
});

test("switching dashboard days loads each journal entry and saves edits to the selected day", async t => {
  const current = "2026-11-29", previous = "2026-11-28";
  t.mock.method(window, "moment", () => ({ format: () => current }));
  const { files } = vault({ [SKIN]: "- 2026-11-29 3\n" }, { props: { [SKIN]: { reasons: ["rain"] } } });
  const w = mountWeight({ today: current, day: current, journals: await readJournals() });
  try {
    await w.findAll(".ui-weight__modes button")[1].trigger("click");
    const [levels, reasons] = w.findAll(".ui-weight__log-row").map(row => row.findAll("button"));
    const selectedLevel = () => levels.findIndex(button => button.classes().includes("ui-btn--on"));
    assert.equal(selectedLevel(), 3);
    await w.setProps({ day: previous });
    assert.equal(selectedLevel(), -1);
    await levels[0].trigger("click");
    await reasons[0].trigger("click");
    assert.equal(files[SKIN], "- 2026-11-29 3\n- 2026-11-28 0 rain\n");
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
  const { files, local } = vault({ [SKIN]: "" });
  const w = mountWeight();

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
    assert.match(files[`${JOURNALS}/Живот.md`],
      /^---\ntype: journal\nlag: 0\nreasons:\n  - "🥛 молоко"\n---\n/);
    // picked: shown once the card loads it
    assert.equal(local["ui-journal"], `${JOURNALS}/Живот.md`);
  } finally { windows.restore(); }
});

test("Weight: 🗑 by a journal's list asks first, then puts the journal in the trash; closed: nothing", async () => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  const { files } = vault({ [SKIN]: "- 2026-11-05 1\n", [GUT]: "" });
  const w = mountWeight();

  try {
    await w.findAll(".ui-weight__modes button")[1].trigger("click");
    await w.find(".ui-weight__delete").trigger("click");
    const no = await windows.next();

    assert.deepEqual(no.props,
      { title: "✦ Delete the journal «Skin»?", lines: [], submit: "Delete" });
    await no.close();
    assert.equal(files[SKIN], "- 2026-11-05 1\n");
    await w.find(".ui-weight__delete").trigger("click");
    await (await windows.next()).submit();
    assert.equal(SKIN in files, false);
  } finally { windows.restore(); }
});

test("Weight: the log's picks follow the data: a new day starts empty", async () => {
  const entry = { date: today, level: 1, reasons: [] };
  const withEntry = value => [{ ...journals[0], entries: new Map([[today, value]]) }];

  vault({ [SKIN]: "" });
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

test("Weight: every journal of the folder, by name, its reasons, lag and today's entry", async () => {
  vault({ [SKIN]: "- 2026-11-05 2 🍰 sweets\n", [GUT]: "" }, { props: { [SKIN]: { reasons: ["🍰 sweets"], lag: 1 }, [GUT]: {} } });
  const { logs } = new WeightOverview(null, await readJournals(), null, today, today);

  assert.deepEqual(logs.map(l => [l.name, l.path, l.lag, l.reasons]), [["Gut", GUT, 0, []], ["Skin", SKIN, 1, ["🍰 sweets"]]]);
  assert.deepEqual(logs[1].now, { date: "2026-11-05", level: 2, reasons: ["🍰 sweets"] });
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

test("trashJournal sends only the selected journal to Obsidian's trash", async () => {
  const { trashJournal } = await import("#/entities/weight/index.js");
  const { files } = vault({ [SKIN]: "- 2026-11-05 1\n", [GUT]: "- 2026-11-05 2\n" });

  await trashJournal(SKIN);
  await trashJournal(SKIN);
  assert.deepEqual(files, { [GUT]: "- 2026-11-05 2\n" });
});
