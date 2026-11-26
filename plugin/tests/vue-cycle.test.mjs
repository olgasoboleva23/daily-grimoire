import "./stubs/dom.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { vault } from "./stubs/vault.mjs";
import { CYCLE_JSON } from "#/shared/config/index.js";

let mount, CycleWidget;
before(async () => {
  ({ mount } = await import("@vue/test-utils"));
  CycleWidget = (await import("#/widgets/cycle/ui/CycleWidget.vue")).default;
});

const data = {
  day: "2026-11-04", page: true, info: true, mark: { kind: "end", text: "ended yesterday" },
  head: { day: 3, period: true, phase: "period", title: "MP 1/4\n\nday 1–5 · period", next: "02.12", when: "in 28 d" },
  rows: [{ start: "2026-11-02", when: "02.11 – now", length: "3 d period · 3 d so far", pills: ["period", "period", "period"] }],
  charts: [{ title: "cycle", kind: "len", avg: "avg 29 d", line: 96, cols: [{ v: 28, height: 93 }, { v: 30, height: 100 }] }],
};

test("Cycle: folded shows the head and the buttons; a click on the head unfolds it (kept on this device); ended yesterday: written", async () => {
  const records = { c1: { kind: "start", date: "2026-11-02" } };
  const { cycleStore } = await import("#/entities/cycle/index.js");
  cycleStore.putRecords(records);
  const { files, local } = vault({ [CYCLE_JSON]: JSON.stringify(records) });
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
  await new Promise(r => setTimeout(r));
  assert.deepEqual(JSON.parse(files[CYCLE_JSON]), { ...records, c2: { kind: "end", date: "2026-11-03" } });
});

test("Cycle: no note, no data", () => {
  const none = { day: "2026-11-04", page: false, info: false, mark: { kind: "start", text: "started today" }, rows: [] };
  const w = mount(CycleWidget, { props: { state: { data: none } } });
  assert.match(w.text(), /Create 00 System\/Data\/cycle\.json/);
  const empty = mount(CycleWidget, { props: { state: { data: { ...none, page: true } } } });
  assert.match(empty.text(), /No data yet/);
});

test("ending yesterday respects a start saved since the card was drawn", async () => {
  const { cycleStore } = await import("#/entities/cycle/index.js");
  const old = { c1: { kind: "start", date: "2026-10-01" } };
  cycleStore.putRecords(old);
  const { files } = vault({ [CYCLE_JSON]: JSON.stringify({ ...old, c2: { kind: "start", date: data.day } }) });
  const widget = mount(CycleWidget, { props: { state: { data } } });
  await widget.get(".ui-cycle__btns button").trigger("click");
  await new Promise(resolve => setTimeout(resolve));
  assert.deepEqual(JSON.parse(files[CYCLE_JSON]).c3, { kind: "end", date: data.day });
  widget.unmount();
});
