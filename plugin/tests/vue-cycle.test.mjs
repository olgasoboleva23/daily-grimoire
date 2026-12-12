import "./stubs/dom.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { cycles } from "#/entities/cycle/model/repository/cycle.js";
import { testDatabase } from "./stubs/database.mjs";
import { testWindows } from "./stubs/windows.mjs";
import { ref } from "vue";

let mount, CycleWidget;
before(async () => {
  window.moment = () => ({ format: () => "2026-11-04" });
  ({ mount } = await import("@vue/test-utils"));
  CycleWidget = (await import("#/widgets/cycle/ui/CycleWidget.vue")).default;
});

const data = {
  day: "2026-11-04", info: true, mark: { kind: "end", start: "2026-11-02", day: "2026-11-04", text: "Завершить месячные" },
  head: { day: 3, period: true, phase: "period", title: "MP 1/4\n\nday 1–5 · period", next: "02.12", when: "in 28 d" },
  rows: [{ start: "2026-11-02", when: "02.11 – now", length: "3 d period · 3 d so far", pills: ["period", "period", "period"] }],
  charts: [{ title: "cycle", kind: "len", avg: "avg 29 d", line: 96, cols: [{ v: 28, height: 93 }, { v: 30, height: 100 }] }],
};

test("Cycle: folded shows the head and the buttons; a click on the head unfolds it (kept on this device); end date defaults to two days ago and saves the chosen date", async t => {
  const windows = testWindows();
  t.after(() => windows.restore());
  const records = { c1: { kind: "start", date: "2026-11-02" } };
  const { useCycleStore } = await import("#/entities/cycle/index.js");
  const cycleStore = useCycleStore();
  cycleStore.log = Object.values(records);
  const { local } = await testDatabase(t);
  await cycles.edit(() => records);
  const w = mount(CycleWidget, { props: { state: { data } } });
  assert.ok(w.classes().includes("ui-cycle--folded"));
  assert.equal(w.find(".ui-cycle__day").text(), "day 3 · period");
  assert.equal(w.find(".ui-cycle__day").attributes("aria-label"), "MP 1/4\n\nday 1–5 · period");   // the tooltip
  assert.ok(!w.find(".ui-cycle__rows").exists());
  await w.find(".ui-cycle__head").trigger("click");
  assert.equal(local["winx-cycle-open"], "1");
  assert.equal(w.findAll(".ui-cycle__pill--period").length, 3);
  await w.findAll(".ui-cycle__tabs button")[1].trigger("click");
  assert.equal(w.find(".ui-cycle__chart-avg").text(), "avg 29 d");
  await w.find(".ui-cycle__btns button").trigger("click");
  const modal = await windows.next();
  const date = modal.wrapper.get('input[type="date"]');
  assert.equal(date.element.value, "2026-11-02");
  assert.deepEqual(await cycles.all(), records);
  await date.setValue("2026-11-03");
  await modal.submit();
  assert.deepEqual(await cycles.all(), { ...records, c2: { kind: "end", date: "2026-11-03" } });
});

test("Cycle shows the missing file or the empty journal when its data changes", async () => {
  const { useCycleStore } = await import("#/entities/cycle/index.js");
  const { nextTick } = await import("vue");
  const cycleStore = useCycleStore();
  cycleStore.log = null;
  const none = { day: "2026-11-04", info: false, mark: { kind: "start", text: "started today" }, rows: [] };
  const w = mount(CycleWidget, { props: { state: { data: none } } });
  assert.match(w.text(), /Create 00 System\/Data\/daily-grimoire\.sqlite/);
  cycleStore.log = [];
  await nextTick();
  assert.match(w.text(), /No data yet/);
  w.unmount();
});

test("an end date cannot be applied to another period after the date field opens", async t => {
  const windows = testWindows();
  t.after(() => windows.restore());
  const { useCycleStore } = await import("#/entities/cycle/index.js");
  const old = { c1: { kind: "start", date: "2026-11-02" } };
  useCycleStore().log = Object.values(old);
  await testDatabase(t);
  await cycles.edit(() => old);
  const widget = mount(CycleWidget, { props: { state: { data } } });
  await widget.get(".ui-cycle__btns button").trigger("click");
  const modal = await windows.next();
  const changed = { ...old, c2: { kind: "start", date: data.day } };
  await cycles.edit(() => changed);
  await modal.submit();
  assert.deepEqual(await cycles.all(), changed);
  assert.ok(windows.all.includes(modal));
  widget.unmount();
});

test("history edits saved start and end dates in place, including a one-day period", async t => {
  const windows = testWindows();
  t.after(() => windows.restore());
  const { useCycleStore } = await import("#/entities/cycle/index.js");
  const { loadCycle } = await import("#/widgets/cycle/lib/cycle.js");
  const records = { c1: { kind: "start", date: "2026-11-01" }, c2: { kind: "end", date: "2026-11-03" } };
  await testDatabase(t);
  await cycles.edit(() => records);
  const store = useCycleStore();
  store.log = Object.values(records);
  const state = { data: await loadCycle({ day: data.day }) };
  const widget = mount(CycleWidget, { props: { state } });
  for (const [key, date] of [["c1", "2026-11-02"], ["c2", "2026-11-02"]]) {
    await widget.get(".ui-cycle__btns button:last-child").trigger("click");
    const history = await windows.next();
    const row = history.wrapper.findAll(".ui-field").find(el => el.text().includes(records[key].date));
    await row.get("button").trigger("click");
    const modal = await windows.next();
    const input = modal.wrapper.get("input");
    assert.equal(input.element.value, records[key].date);
    await input.setValue("2026-10-31");
    if (key === "c2") assert.equal(modal.wrapper.get(".ui-window__submit").element.disabled, true);
    await input.setValue(date);
    await modal.submit();
    records[key].date = date;
    assert.deepEqual(await cycles.all(), records);
    store.log = Object.values(records);
    await widget.setProps({ state: { data: await loadCycle({ day: data.day }) } });
  }
  widget.unmount();
});

test("an open Cycle card follows the period saved in Settings from its loaded journal", async t => {
  const { flushPromises } = await import("@vue/test-utils");
  const { CycleCard } = await import("#/widgets/cycle/index.js");
  const { useCycleStore } = await import("#/entities/cycle/index.js");
  const cycleStore = useCycleStore();
  const { applyConfig } = await import("#/shared/config/index.js");
  const { app } = vault({});
  app.workspace.on = () => ({ off() {} });
  HTMLElement.prototype.isShown = () => true;
  const root = document.body.appendChild(document.createElement("div"));
  cycleStore.log = [{ kind: "start", date: "2026-11-02" }];
  applyConfig({ cycle: { period: 5 } });
  const card = mount(CycleCard, { attachTo: root, global: { provide: { dashboardDate: ref(data.day) } } });
  t.after(() => { card.unmount(); root.remove(); applyConfig(); });
  await flushPromises();
  const label = () => card.get(".ui-cycle__day").attributes("aria-label");
  assert.match(label(), /day 1–5 · period/);
  applyConfig({ cycle: { period: 7 } });
  await flushPromises();
  assert.match(label(), /day 1–7 · period/);
});
