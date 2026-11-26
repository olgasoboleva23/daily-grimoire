import "./stubs/dom.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setApp } from "#/shared/host/index.js";

const require = createRequire(import.meta.url);
let vue, mount, Dashboard, DashboardDate, todayYmd;
const triggered = [];
before(async () => {
  window.moment = require("moment");
  setApp({ loadLocalStorage: () => null, vault: { on: () => ({}) }, workspace: {
    on: () => ({}), trigger: name => triggered.push(name),
  } });
  vue = await import("vue");
  ({ mount } = await import("@vue/test-utils"));
  Dashboard = (await import("#/pages/dashboard/index.js")).default;
  DashboardDate = (await import("#/pages/dashboard/ui/DashboardDate.vue")).default;
  ({ todayYmd } = await import("#/shared/lib/dates.js"));
});

function page() {
  const state = vue.reactive({ date: "2026-11-10" });
  const wrapper = mount(Dashboard, { props: { state }, global: { stubs: { UiWidget: true } } });
  return { state, wrapper };
}

test("dashboard date: today saves null; the new date is in the DOM before widgets reload", async () => {
  const { state, wrapper } = page();
  assert.equal(wrapper.attributes("data-date"), "2026-11-10");
  assert.ok(wrapper.find(".ui-dash__date input").exists());
  wrapper.findComponent(DashboardDate).vm.$emit("go", todayYmd());
  await vue.nextTick();
  assert.equal(state.date, null);
  assert.equal(wrapper.attributes("data-date"), todayYmd());
  assert.deepEqual(triggered, ["ui:date"]);
  wrapper.unmount();
});

test("a dashboard date restored by Back / Forward is drawn", async () => {
  const { state, wrapper } = page();
  state.date = "2026-11-05";
  await vue.nextTick();
  assert.equal(wrapper.attributes("data-date"), "2026-11-05");
  wrapper.unmount();
});

test("the open dashboard changes its market title when the theme changes", async () => {
  const { applyConfig } = await import("#/shared/config/index.js");
  const { taskStore } = await import("#/entities/task/index.js");
  const { wrapper } = page();
  const marketTitle = () => wrapper.findAllComponents({ name: "UiWidget" })
    .map(w => w.props("card")?.title).filter(Boolean).at(-1);
  try {
    assert.equal(marketTitle(), "Celestial");
    for (const theme of ["gothic", "da2", "winx-dark"]) {
      applyConfig({ theme });
      taskStore.version.value++;
      await vue.nextTick();
      assert.equal(marketTitle(), theme === "winx-dark" ? "Celestial" : "Market");
    }
  } finally { wrapper.unmount(); applyConfig(); }
});

test("Goals follows the selected date and XP catches up with a changed task on return", async () => {
  const { vault } = await import("./stubs/vault.mjs");
  const { goalStore } = await import("#/entities/goal/index.js");
  const { taskStore } = await import("#/entities/task/index.js");
  const { default: config, MASTER } = await import("#/shared/config/index.js");
  const { GoalsCard } = await import("#/widgets/goals/index.js");
  const { XpTodayCard } = await import("#/widgets/xp/index.js");
  const { flushPromises } = await import("@vue/test-utils");
  const moment = window.moment;
  const date = iso => {
    const day = moment.utc(iso);
    return {
      toFormat: () => iso,
      startOf: unit => date(day.clone().startOf(unit).format("YYYY-MM-DD")),
      endOf: unit => date(day.clone().endOf(unit).format("YYYY-MM-DD")),
      diff: other => ({ days: day.diff(moment.utc(other.toFormat()), "days") }),
      plus: span => date(day.clone().add(span).format("YYYY-MM-DD")),
      minus: span => date(day.clone().subtract(span).format("YYYY-MM-DD")),
    };
  };
  const { app } = vault({}, { dataview: { page: () => ({}), date, index: { initialized: true } } });
  const listeners = new Map();
  const on = (name, fn) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    const group = listeners.get(name);
    group.add(fn);
    return { off: () => group.delete(fn) };
  };
  const fire = name => listeners.get(name)?.forEach(fn => fn());
  app.workspace.on = app.metadataCache.on = on;
  HTMLElement.prototype.isShown = function () { return !this.closest("[hidden]"); };
  const root = document.body.appendChild(document.createElement("div"));
  root.dataset.date = "2026-11-02";
  goalStore.putGoals({ g1: { name: "Practice", days: [1] } });
  taskStore.putRecords({ t1: { name: "Practice", difficulty: "easy", goal: "g1" } });
  taskStore.put(MASTER, "- [ ] t1");
  const goals = mount(GoalsCard, { attachTo: root });
  const xp = mount(XpTodayCard, { attachTo: root });
  try {
    await flushPromises();
    assert.equal(goals.get(".ui-goal__dot--sel").attributes("aria-label"), "2026-11-02");
    root.dataset.date = "2026-11-03";
    fire("ui:date");
    await flushPromises();
    assert.equal(goals.get(".ui-goal__dot--sel").attributes("aria-label"), "2026-11-03");
    root.hidden = true;
    taskStore.put(MASTER, "- [x] t1 [completion:: 2026-11-03]");
    await flushPromises();
    assert.match(xp.get(".ui-xp__aura").text(), /• 0 XP$/);
    root.hidden = false;
    fire("ui:page");
    await flushPromises();
    assert.ok(xp.get(".ui-xp__aura").text().endsWith(`• ${config.xpMap.easy} XP`));
    assert.match(goals.get(".ui-goal__count").text(), /^1 of 1/);
  } finally { goals.unmount(); xp.unmount(); root.remove(); }
});
