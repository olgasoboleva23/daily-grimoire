import "./stubs/dom.mjs";
import { setMaster, setTaskRecords } from "./stubs/task-data.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { LevelTodayCard, LifeAreasCard, XpTodayCard } from "#/widgets/xp/index.js";
import { applyConfig } from "#/shared/config/index.js";

const day = "2026-11-02", today = "2026-11-04";

test("LevelToday counts XP through the selected day and health as of today", () => {
  setTaskRecords({ 1: { difficulty: "medium" }, 2: { difficulty: "easy" } });
  setMaster([
    "- [x] 1 [completion:: 2026-11-02]", "- [ ] 1 [due:: 2026-11-03]",
    "- [x] 2 [completion:: 2026-11-04]",
  ].join("\n"));
  const w = mount(LevelTodayCard, { props: { day, today } });
  assert.equal(w.get(".ui-level__text").text(), "Level: 1 | Total XP: 10");
  assert.equal(w.get(".ui-level__progress-fill").element.style.width, "10.0%");
  const vital = w.get(".ui-level__vital--hp");
  assert.equal(vital.attributes("aria-label"), "missed tasks −4, done today +1");
  assert.equal(vital.get(".ui-level__vital-value").text(), "47/50");
  w.unmount();
});

test("Life Areas totals four weeks through the selected date and reads the applied chart colors", async t => {
  t.mock.getter(HTMLElement.prototype, "clientWidth", () => 367);
  let chart, borderColor, pink = "#f4a6c8";
  window.renderChart = async (config, box) => {
    chart = config;
    const canvas = box.appendChild(document.createElement("canvas"));
    canvas.style.setProperty("--ui-accent", pink);
    borderColor = config.data.datasets[0].borderColor({ chart: { canvas } });
    return { destroy() {} };
  };
  setTaskRecords({ 1: { difficulty: "medium", area: "body" } });
  setMaster(["2026-10-05", "2026-10-06", day, "2026-11-03"]
    .map(d => `- [x] 1 [completion:: ${d}]`).join("\n"));
  const w = mount(LifeAreasCard, { attachTo: document.body, props: { day } });
  try {
    await nextTick();
    assert.equal(w.get(".ui-areas__caption").text(), "last 4 weeks");
    assert.equal(chart.data.datasets[0].data[chart.data.labels.indexOf("Vitality")], 20);
    const canvas = w.get("canvas").element;
    canvas.style.setProperty("--ui-chart-grid", "#65575c6b");
    const radar = chart.options.scales.r;
    assert.equal(radar.grid.color({ chart: { canvas } }), "#65575c6b");
    assert.equal(radar.angleLines.color({ chart: { canvas } }), "#65575c6b");
    pink = "#123456";
    applyConfig({ theme: "gothic" });
    await nextTick();
    assert.equal(borderColor, "rgba(18, 52, 86, 1)");
  } finally { w.unmount(); applyConfig(); }
});

test("a hidden dashboard draws the latest radar when its chart box gains width", async t => {
  let width = 0, resize, observed, draws = 0, labels;
  t.mock.getter(HTMLElement.prototype, "clientWidth", () => width);
  const original = window.ResizeObserver;
  t.after(() => { window.ResizeObserver = original; });
  window.ResizeObserver = class {
    constructor(callback) { resize = callback; }
    observe(box) { observed = box; }
    disconnect() { observed = null; }
  };
  window.renderChart = config => {
    draws++;
    labels = config.data.datasets[0].data;
    return { destroy() {} };
  };
  setTaskRecords({ 1: { difficulty: "medium", area: "body" } });
  setMaster("- [x] 1 [completion:: 2026-11-04]");
  const w = mount(LifeAreasCard, { attachTo: document.body, props: { day } });
  try {
    await w.setProps({ day: today });
    assert.equal(draws, 0);
    assert.ok(observed === w.get(".ui-chart").element, "observer follows the chart box");
    width = 367;
    resize();
    await flushPromises();
    assert.equal(draws, 1);
    assert.ok(labels.includes(10));
    resize();
    await nextTick();
    assert.equal(draws, 1);
  } finally { w.unmount(); }
  assert.ok(observed === null, "observer disconnected");
});

test("Life Areas retries its radar after Charts becomes available", async t => {
  t.mock.method(console, "error", () => {});
  t.mock.getter(HTMLElement.prototype, "clientWidth", () => 367);
  delete window.renderChart;
  const w = mount(LifeAreasCard, { attachTo: document.body, props: { day } });
  await flushPromises();
  assert.match(w.text(), /couldn't draw/);
  let drawn;
  window.renderChart = async config => { drawn = config.type; return { destroy() {} }; };
  await w.get(".ui-empty__retry").trigger("click");
  await flushPromises();
  assert.equal(drawn, "radar");
  assert.equal(w.get(".ui-areas__caption").text(), "last 4 weeks");
  w.unmount();
});

test("XP Today draws the selected calendar month, including February in a leap year", async () => {
  const w = mount(XpTodayCard, { props: { day: "2024-02-29" } });
  assert.equal(w.findAll(".ui-xp__cell").length, 29);
  await w.setProps({ day: "2025-02-02" });
  assert.equal(w.findAll(".ui-xp__cell").length, 28);
  w.unmount();
});
