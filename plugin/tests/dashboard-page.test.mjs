import "./stubs/dom.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setApp } from "#/shared/host/index.js";

const require = createRequire(import.meta.url);
let vue, mount, Dashboard, DashboardDate, todayYmd;
before(async () => {
  window.moment = require("moment");
  setApp({ loadLocalStorage: () => null, vault: { on: () => ({}) }, workspace: {
    on: () => ({}),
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

test("dashboard date: choosing today restores the default date for its cards", async () => {
  const { state, wrapper } = page();
  assert.equal(wrapper.attributes("data-date"), "2026-11-10");
  assert.ok(wrapper.find(".ui-dash__date input").exists());
  wrapper.findComponent(DashboardDate).vm.$emit("go", todayYmd());
  await vue.nextTick();
  assert.equal(state.date, null);
  assert.equal(wrapper.attributes("data-date"), todayYmd());
  assert.equal(wrapper.getComponent(DashboardDate).props("date"), todayYmd());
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
  const { Goal, useGoalStore } = await import("#/entities/goal/index.js");
  const goalStore = useGoalStore();
  const { setMaster, setTaskRecords } = await import("./stubs/task-data.mjs");
  const { useSettingsStore, applyConfig } = await import("#/shared/config/index.js");
  const settingsStore = useSettingsStore();
  goalStore.goals = [new Goal({ key: "g1", name: "Practice", days: [1] }, 1)];
  setTaskRecords({ 1: { name: "Practice", difficulty: "easy", goal: "g1" } });
  setMaster("- [ ] 1");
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
    setMaster("- [x] 1 [completion:: 2026-11-03]");
    await vue.nextTick();
    wrapper.element.hidden = false;
    assert.ok(aura().endsWith(`• ${settingsStore.xpMap.easy} XP`));
    assert.match(wrapper.get(".ui-goal__count").text(), /^1 of 1/);
    applyConfig({ difficulties: { easy: { xp: 11 } } });
    await vue.nextTick();
    assert.match(aura(), /• 11 XP$/);
  } finally { wrapper.unmount(); applyConfig(); }
});

test("the dashboard keeps its busy pill through the last overlapping widget reload", async () => {
  const { default: Widget } = await import("#/shared/ui/UiWidget.vue");
  const cards = [];
  const TestWidget = { ...Widget, __name: "TestWidget" };
  const controlled = vue.defineComponent({
    inheritAttrs: false,
    setup() {
      const widget = vue.ref(null);
      const pending = [];
      const load = () => new Promise(resolve => pending.push(resolve));
      cards.push({ widget, pending });
      return () => vue.h(TestWidget, { ref: widget, load },
        { default: ({ data }) => vue.h("div", data.label) });
    },
  });
  const wrapper = mount(Dashboard, {
    props: { state: { date: "2026-11-10" } },
    global: { stubs: { UiWidget: controlled } },
  });
  try {
    assert.ok(cards.length >= 2);
    for (const card of cards) card.pending.shift()({ label: "initial" });
    await vue.nextTick(); await vue.nextTick();
    assert.equal(wrapper.classes("ui-dash--busy"), false);
    const [first, last] = cards.slice(0, 2).map(card => card.widget.value.refresh());
    await vue.nextTick();
    assert.equal(wrapper.classes("ui-dash--busy"), true);
    cards[0].pending.shift()({ label: "first update" });
    await first;
    assert.match(wrapper.text(), /first update/);
    assert.equal(wrapper.classes("ui-dash--busy"), true);
    cards[1].pending.shift()({ label: "last update" });
    await last; await vue.nextTick();
    assert.match(wrapper.text(), /last update/);
    assert.equal(wrapper.classes("ui-dash--busy"), false);
  } finally { wrapper.unmount(); }
});

test("the compass focuses a free question and keeps it while exploring the dial", async t => {
  const { testWindows } = await import("./stubs/windows.mjs");
  const windows = testWindows();
  const { wrapper } = page();
  t.after(() => { windows.restore(); wrapper.unmount(); });
  await wrapper.get('[aria-label="Golden Compass"]').trigger("click");
  const { wrapper: compass } = await windows.next();
  const input = compass.get("textarea");
  assert.equal(document.activeElement, input.element);
  await input.setValue("Как найти Луну? & + #1");
  const angle = () => compass.get(".ui-compass__pointer").element.style.getPropertyValue("--angle");

  assert.equal(angle(), "42deg");
  await compass.get('[aria-label="Hourglass"]').trigger("click");
  assert.equal(angle(), "0deg");
  assert.equal(compass.get(".ui-compass__detail").text(), "Hourglass");
  await compass.get(".ui-compass__dial").trigger("keydown.left");
  assert.equal(angle(), "-10deg");
  assert.equal(compass.get(".ui-compass__detail").text(), "Owl");
  await compass.get(".ui-compass__detail").trigger("click");
  assert.equal(document.activeElement.getAttribute("aria-label"), "Owl");
  const url = new URL(compass.get("a").attributes("href"));
  assert.equal(url.origin + url.pathname, "https://www.google.com/search");
  assert.equal(url.searchParams.get("udm"), "50");
  assert.equal(url.searchParams.get("q"), "Как найти Луну? & + #1");
});
