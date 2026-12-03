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
  setTaskRecords({ t1: { difficulty: "medium" }, t2: { difficulty: "easy" } });
  setMaster([
    "- [x] t1 [completion:: 2026-11-02]", "- [ ] t1 [scheduled:: 2026-11-03]",
    "- [x] t2 [completion:: 2026-11-04]",
  ].join("\n"));
  const w = mount(LevelTodayCard, { props: { day, today } });
  assert.equal(w.get(".ui-level__text").text(), "Level: 1 | Total XP: 10");
  assert.equal(w.get(".ui-level__progress-fill").element.style.width, "10.0%");
  const vital = w.get(".ui-level__vital--hp");
  assert.equal(vital.attributes("aria-label"), "missed tasks −4, done today +1");
  assert.equal(vital.get(".ui-level__vital-value").text(), "47/50");
  w.unmount();
});

test("Life Areas totals four weeks through the selected date and reads the applied chart colors", async () => {
  let chart, borderColor, pink = "#f4a6c8";
  window.renderChart = async (config, box) => {
    chart = config;
    const canvas = box.appendChild(document.createElement("canvas"));
    canvas.style.setProperty("--ui-pink-deep", pink);
    borderColor = config.data.datasets[0].borderColor({ chart: { canvas } });
    return { destroy() {} };
  };
  setTaskRecords({ t1: { difficulty: "medium", area: "body" } });
  setMaster(["2026-10-05", "2026-10-06", day, "2026-11-03"]
    .map(d => `- [x] t1 [completion:: ${d}]`).join("\n"));
  const w = mount(LifeAreasCard, { attachTo: document.body, props: { day } });
  try {
    await nextTick();
    assert.equal(w.get(".ui-areas__caption").text(), "last 4 weeks");
    assert.equal(chart.data.datasets[0].data[chart.data.labels.indexOf("Vitality")], 20);
    pink = "#123456";
    applyConfig({ theme: "gothic" });
    await nextTick();
    assert.equal(borderColor, "rgba(18, 52, 86, 1)");
  } finally { w.unmount(); applyConfig(); }
});

test("Life Areas retries its radar after Charts becomes available", async t => {
  t.mock.method(console, "error", () => {});
  delete window.renderChart;
  const w = mount(LifeAreasCard, { props: { day } });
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
