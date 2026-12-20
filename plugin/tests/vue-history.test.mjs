// The history buttons open the same viewer with the complete list for their card.
import "./stubs/dom.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { flushPromises, mount } from "@vue/test-utils";
import { vault } from "./stubs/vault.mjs";
import { testDatabase, seedMeasurements, seedMarket } from "./stubs/database.mjs";
import { testWindows } from "./stubs/windows.mjs";
import cycleWidget from "#/widgets/cycle/ui/CycleWidget.vue";
import { loadCycle } from "#/widgets/cycle/lib/cycle.js";
import weight from "#/widgets/weight/ui/index.vue";
import { Measurement } from "#/entities/weight/index.js";
import celestialMarket from "#/widgets/market/ui/index.vue";

async function checkWindow(card, props, button, title, expected) {
  const windows = testWindows();
  const view = mount(card, { props });
  try {
    const trigger = view.findAll("button").find(b => b.text() === button);
    assert.ok(trigger, button);
    await trigger.trigger("click");
    await flushPromises();
    const [modal] = windows.all;
    assert.equal(modal?.title, title);
    const rows = modal.wrapper.findAll(".ui-field").map(row =>
      [row.get(".setting-item-name").text(), row.get(".ui-field__label").text()]);
    assert.deepEqual(rows, expected);
    if (!rows.length) assert.match(modal.wrapper.text(), /No entries yet/);
    await modal.close();
  } finally {
    view.unmount();
    windows.restore();
  }
}

window.moment = () => ({ format: () => "2026-10-10" });
window.renderChart = async () => ({ destroy() {} });


test("Cycle dates shows every recorded boundary, including older cycles, newest first", async () => {
  vault();
  const { useCycleStore } = await import("#/entities/cycle/index.js");
  const cycleStore = useCycleStore();
  cycleStore.log = [{ kind: "end", date: "2025-01-10" },
    { kind: "start", date: "2026-10-01" }, { kind: "start", date: "2025-01-06" }];
  await checkWindow(cycleWidget, { state: { data: await loadCycle({ day: "2026-10-10" }) } }, "dates", "Cycle history", [
    ["2026-10-01", "Start"], ["2025-01-10", "End"], ["2025-01-06", "Start"],
  ]);
});

test("Weight list includes measurements older than its chart", async t => {
  const recent = { date: "2026-10-10", kg: 61.5 };
  await testDatabase(t);
  await seedMeasurements({ 1: recent, 2: { date: "2025-02-01", kg: 60 } });
  await checkWindow(weight, { today: recent.date, day: recent.date, records: [recent], journals: [] }, "✦ list", "Weight history", [
    ["2026-10-10", "61.5 kg"], ["2025-02-01", "60 kg"],
  ]);
});

test("editing an old weight in history updates only the selected measurement on that date", async t => {
  await testDatabase(t);
  const date = "2025-02-01";
  const records = [{ id: 3, date, kg: 50 }, { id: 8, date, kg: 51.1 }];
  await seedMeasurements(Object.fromEntries(records.map(({ id, ...row }) => [id, row])));
  const windows = testWindows();
  const card = mount(weight, { props: { today: "2026-10-10", day: "2026-10-10", records, journals: [] } });
  try {
    await card.get(".ui-weight__list").trigger("click");
    const modal = await windows.next();
    const row = modal.wrapper.findAll(".ui-field")[1];
    await row.get("button").trigger("click");
    assert.equal(row.get("input").element.value, "51.1");
    await row.get("input").setValue("51.2");
    await row.get("input").trigger("keydown", { key: "Enter" });
    await flushPromises();
    assert.deepEqual(await Measurement.history(), [records[0], { ...records[1], kg: 51.2 }]);
  } finally {
    card.unmount();
    windows.restore();
  }
});

test("Market history keeps repeated purchases and past purchases of archived items", async t => {
  await testDatabase(t);
  await seedMarket({
    products: { 1: { name: "Tea", type: "food" }, 2: { name: "Pear", type: "food", deleted: true },
      3: { name: "Rice", type: "food" } },
    list: { 1: { item: 2, done: "2025-01-01" },
      2: { item: 1, done: "2026-02-01" },
      3: { item: 1, done: "2026-02-01" },
      4: { item: 3, done: null } },
  });
  await checkWindow(celestialMarket, { today: "2026-10-10" }, "✦ history", "Market history", [
    ["2026-02-01", "Tea"], ["2026-02-01", "Tea"], ["2025-01-01", "Pear"],
  ]);
});

test("Market history can be opened before the first purchase", async t => {
  await testDatabase(t);
  await seedMarket({ products: { 3: { name: "Rice", type: "food" } },
    list: { 1: { item: 3, done: null } } });
  await checkWindow(celestialMarket, { today: "2026-10-10" }, "✦ history", "Market history", []);
});

async function exportPanel(t, component, props, button) {
  const windows = testWindows();
  const view = mount(component, { props });
  const original = window.require;
  const writes = [];
  t.after(() => {
    window.require = original;
    windows.restore();
    view.unmount();
  });
  window.require = module => {
    if (module === "electron") return { remote: { dialog: {
      showSaveDialog: async ({ defaultPath }) => ({ filePath: "/chosen/" + defaultPath }),
    } } };
    assert.equal(module, "node:fs/promises");
    return { writeFile: async (path, text) => writes.push({ path, text }) };
  };
  await view.findAll("button").find(b => b.text() === button).trigger("click");
  const { wrapper } = await windows.next();
  const panel = wrapper.get(".ui-foldable-panel");
  await panel.get("button").trigger("click");
  const [from, to] = panel.findAll('input[type="date"]');
  const save = panel.get(".mod-cta");
  const info = panel.get('[aria-label="File example"]');

  return { from, to, save, writes, async preview() {
    await info.trigger("click");
    return windows.next();
  }, async exportAs(format) {
    await panel.get(`[aria-label="${format}"]`).trigger("click");
    await save.trigger("click");
    await flushPromises();
    return writes.at(-1);
  } };
}

test("weight CSV includes both ends of the last 30 days and every measurement on a chosen day", async t => {
  await testDatabase(t);
  const records = [{ date: "2026-10-10", kg: 61.5 }];
  await seedMeasurements({
    1: records[0], 2: { date: "2026-09-10", kg: 60 },
    3: { date: "2026-09-11", kg: 59 }, 4: { date: "2026-09-11", kg: 59.5 },
  });
  const props = { day: records[0].date, today: records[0].date, records, journals: [] };
  const panel = await exportPanel(t, weight, props, "✦ list");
  const { from, to, save } = panel;
  const example = await panel.preview();
  assert.equal(example.wrapper.get("pre").text().split(/\r?\n/)[0], "date,kg");
  await example.close();
  assert.equal(from.element.value, "2026-09-11");
  assert.equal(to.element.value, "2026-10-10");
  assert.deepEqual(await panel.exportAs("CSV"), {
    path: "/chosen/weight_2026-09-11_2026-10-10.csv",
    text: "\uFEFFdate,kg\r\n2026-09-11,59\r\n2026-09-11,59.5\r\n2026-10-10,61.5\r\n",
  });
  await to.setValue("2026-09-10");
  assert.ok(save.element.disabled);
  await from.setValue("2026-09-10");
  assert.equal((await panel.exportAs("CSV")).text, "\uFEFFdate,kg\r\n2026-09-10,60\r\n");
  await from.setValue("");
  assert.ok(save.element.disabled);
  await from.setValue("2025-01-01");
  await to.setValue("2025-02-01");
  assert.ok(save.element.disabled);
});

test("cycle export includes only recorded boundaries inside the chosen dates", async t => {
  vault();
  const { useCycleStore } = await import("#/entities/cycle/index.js");
  const { decode } = await import("@toon-format/toon");
  const log = [
    { kind: "start", date: "2026-08-01" },
    { kind: "start", date: "2026-10-01" }, { kind: "end", date: "2026-10-05" },
  ];
  useCycleStore().log = log;
  const state = { data: await loadCycle({ day: "2026-10-10" }) };
  const panel = await exportPanel(t, cycleWidget, { state }, "dates");
  const example = await panel.preview();
  assert.equal(example.wrapper.get("pre").text().split(/\r?\n/)[0], "date,kind");
  await example.close();
  await panel.from.setValue("2026-10-01");
  await panel.to.setValue("2026-10-05");
  const file = await panel.exportAs("TOON");
  assert.equal(file.path, "/chosen/cycle_2026-10-01_2026-10-05.toon");
  assert.deepEqual(decode(file.text), log.slice(1));
  assert.equal((await panel.exportAs("CSV")).text, "\uFEFFdate,kind\r\n2026-10-01,start\r\n2026-10-05,end\r\n");
});

test("journal TOON preserves zero, full dates and ordered reasons, CSV quotes special characters", async t => {
  await testDatabase(t);
  const { decode } = await import("@toon-format/toon");
  const journal = (await import("#/widgets/weight/ui/BodyLogMode.vue")).default;
  const name = "Сон, день";
  const reasons = ["чай, кофе", 'сон "днём"'];
  const log = { id: 4, name, lag: 0, reasons: [], chart: {} };
  const entries = {
    "2026-10-01": { level: 0, reasons }, "2026-10-02": { level: 2, reasons: [] },
  };
  await seedMeasurements({}, { 4: { ...log, entries } });
  const panel = await exportPanel(t, journal, { log }, "✦ list");
  const example = await panel.preview();
  const content = () => example.wrapper.get("pre").element.textContent;
  const [json, csvView, toon] = example.wrapper.findAll(".ui-field-choice__group button");

  assert.equal(csvView.attributes("aria-pressed"), "true");
  assert.match(content().trim(), /^date,journal,level,reasons/);
  await toon.trigger("click");
  const sample = decode(content());
  assert.deepEqual(sample[0].reasons, ["Sleep", "Walk"]);
  await json.trigger("click");
  assert.deepEqual(JSON.parse(content()), sample);
  await example.close();
  assert.equal(panel.writes.length, 0);
  const file = await panel.exportAs("TOON");
  const reopened = await panel.preview();
  assert.deepEqual(decode(reopened.wrapper.get("pre").element.textContent), sample);
  await reopened.close();
  assert.equal(file.path, "/chosen/journal-4_2026-09-11_2026-10-10.toon");
  assert.deepEqual(decode(file.text), [
    { date: "2026-10-01", journal: name, level: 0, reasons },
    { date: "2026-10-02", journal: name, level: 2, reasons: [] },
  ]);
  const csv = await panel.exportAs("CSV");
  assert.match(csv.text, /2026-10-01,"Сон, день",0,"\[""чай, кофе"",/);
  assert.ok(csv.text.endsWith('2026-10-02,"Сон, день",2,[]\r\n'));
});

test("a cancelled save leaves the same range available for a retry after a disk error", async t => {
  const { Notice } = await import("obsidian");
  await testDatabase(t);
  const day = "2026-10-10";
  const records = [{ date: day, kg: 58 }];
  await seedMeasurements({ 1: records[0] });
  const panel = await exportPanel(t, weight, { day, today: day, records, journals: [] }, "✦ list");
  const original = window.require;
  await panel.from.setValue(day);
  window.require = () => ({ remote: { dialog: { showSaveDialog: async () => ({ canceled: true }) } } });
  Notice.last = "";
  await panel.exportAs("TOON");
  assert.equal(Notice.last, "");
  window.require = key => key === "electron" ? original(key) : {
    writeFile: async () => { throw new Error("disk full"); },
  };
  await panel.exportAs("TOON");
  assert.match(Notice.last, /disk full/);
  window.require = original;
  const file = await panel.exportAs("TOON");
  assert.equal(file.path, "/chosen/weight_2026-10-10_2026-10-10.toon");
  assert.match(file.text, /2026-10-10,58/);
});

test("mobile export uses the chosen file handle or hands a file to the system share sheet", async t => {
  const { Platform } = await import("obsidian");
  const { saveFile } = await import("#/shared/host/index.js");
  Platform.isMobile = true;
  t.after(() => {
    Platform.isMobile = false;
    delete window.showSaveFilePicker;
    delete navigator.canShare;
    delete navigator.share;
  });
  const writes = [];
  window.showSaveFilePicker = async ({ suggestedName }) => ({
    name: suggestedName,
    createWritable: async () => ({ write: text => writes.push(text), close: () => writes.push("closed") }),
  });
  assert.equal(await saveFile("cycle.toon", "data"), "cycle.toon");
  assert.deepEqual(writes, ["data", "closed"]);
  delete window.showSaveFilePicker;
  let file;
  navigator.canShare = ({ files }) => files.length === 1;
  navigator.share = async ({ files }) => { [file] = files; };
  await saveFile("weight.csv", "date,kg");
  assert.equal(file.name, "weight.csv");
  assert.equal(file.type, "text/csv");
  assert.equal(await file.text(), "date,kg");
});
