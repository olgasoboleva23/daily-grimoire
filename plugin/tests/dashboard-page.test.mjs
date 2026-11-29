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
  window.renderChart = async () => ({ destroy() {} });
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
  const { WeightCard } = await import("#/widgets/weight/index.js");
  const { state, wrapper } = page();
  state.date = "2026-11-05";
  await vue.nextTick();
  assert.equal(wrapper.attributes("data-date"), "2026-11-05");
  assert.equal(wrapper.getComponent(WeightCard).props("day"), "2026-11-05");
  wrapper.unmount();
});

test("the open dashboard changes its market title when the theme changes", async () => {
  const { applyConfig } = await import("#/shared/config/index.js");
  const { wrapper } = page();
  const marketTitle = () => wrapper.get('[aria-label="add item"]').element
    .closest(".ui-card__title").querySelector(".ui-card__title-inner").textContent;
  try {
    assert.equal(marketTitle(), "Celestial");
    for (const theme of ["gothic", "da2", "winx-dark"]) {
      applyConfig({ theme });
      await vue.nextTick();
      assert.equal(marketTitle(), theme === "winx-dark" ? "Celestial" : "Market");
    }
  } finally { wrapper.unmount(); applyConfig(); }
});

test("Goals follows the selected date and XP catches up with a changed task on return", async () => {
  const { useGoalStore } = await import("#/entities/goal/index.js");
  const goalStore = useGoalStore();
  const { setMaster, setTaskRecords } = await import("./stubs/task-data.mjs");
  const { settingsStore, applyConfig } = await import("#/shared/config/index.js");
  goalStore.goals = { g1: { name: "Practice", days: [1] } };
  setTaskRecords({ t1: { name: "Practice", difficulty: "easy", goal: "g1" } });
  setMaster("- [ ] t1");
  const { state, wrapper } = page();
  const aura = () => wrapper.get(".ui-xp__aura").text();
  const selected = () => wrapper.get(".ui-goal__dot--sel").attributes("aria-label");
  try {
    state.date = "2026-11-02";
    await vue.nextTick();
    assert.equal(selected(), "2026-11-02");
    state.date = "2026-11-03";
    await vue.nextTick();
    assert.equal(selected(), "2026-11-03");
    assert.match(aura(), /• 0 XP$/);
    wrapper.element.hidden = true;
    setMaster("- [x] t1 [completion:: 2026-11-03]");
    await vue.nextTick();
    wrapper.element.hidden = false;
    assert.ok(aura().endsWith(`• ${settingsStore.xpMap.easy} XP`));
    assert.match(wrapper.get(".ui-goal__count").text(), /^1 of 1/);
    applyConfig({ difficulties: { easy: { xp: 11 } } });
    await vue.nextTick();
    assert.match(aura(), /• 11 XP$/);
  } finally { wrapper.unmount(); applyConfig(); }
});
