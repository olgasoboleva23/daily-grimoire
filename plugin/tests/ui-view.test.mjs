import "./stubs/dom.mjs";
import { vault } from "./stubs/vault.mjs";
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { Keymap } from "obsidian";
import { app, setApp } from "#/shared/host/index.js";

// Vue page lifetimes, Obsidian history and opening a separate tab.
let UiView, made, unloaded, vue, openUi;

before(async () => {
  // Obsidian's DOM helpers the tab uses
  Object.assign(HTMLElement.prototype, {
    addClass(c) { this.classList.add(c); },
    addClasses(c) { this.classList.add(...c); },
    empty() { this.replaceChildren(); },
    createDiv(o = {}) {
      const e = this.appendChild(document.createElement("div"));
      if (o.cls) e.className = o.cls;
      return e;
    },
    hide() { this.style.display = "none"; },
    show() { this.style.display = ""; },
    isShown() { return this.style.display !== "none"; },
  });
  ({ UiView } = await import("#/app/tab/view.ts"));
  ({ openUi } = await import("#/shared/host/index.js"));
  vue = await import("vue");
  const views = {
    dashboard: (await import("#/pages/dashboard/index.js")).default,
    calendar: (await import("#/pages/calendar/index.js")).default,
    projects: (await import("#/pages/projects/index.js")).default,
  };
  for (const [key, Page] of Object.entries(views)) {
    Page.setup = () => {
      made.push(key);
      vue.onUnmounted(() => unloaded.push(key));
      return () => vue.h("div", { class: "ui-view__page" }, key);
    };
  }

});

beforeEach(() => { made = []; unloaded = []; });

// a leaf as Obsidian's: setViewState opens nothing new, it gives the view the state (and keeps
// the result: a history step or not); getLeaf("tab") is another such leaf, its calls noted
function open(syncing = vue.ref(false)) {
  const opened = [], pinned = [], saves = [];
  const workspace = {
    on: () => ({}), trigger() {}, requestSaveLayout: () => saves.push(1),
    getLeaf: type => ({
      setViewState: async s => opened.push([type, s]), setPinned: p => pinned.push(p),
    }),
  };
  const leaf = {
    app: { workspace },
    results: [],
    async setViewState(s) {
      const result = {};
      this.results.push(result);
      await view.setState(s.state, result);
    },
    updateHeader() {},
  };
  const view = new UiView(leaf, syncing);

  view.load();
  return { view, leaf, opened, pinned, saves, ready: view.onOpen() };
}

test("sync status follows each desktop tab across page changes outside its scroller", async () => {
  const syncing = vue.ref(false);
  const first = open(syncing);
  await first.ready;
  await first.view.go("calendar");
  syncing.value = true;
  await vue.nextTick();
  const second = open(syncing);
  await second.ready;
  await second.view.go("dashboard");
  const badge = view => view.contentEl.shadowRoot.querySelector(".ui-view > .ui-syncing");
  const original = badge(first.view);
  assert.match(original.textContent, /syncing/i);
  assert.match(badge(second.view).textContent, /syncing/i);
  await first.view.go("dashboard");
  assert.equal(badge(first.view), original);
  await first.view.onClose();
  syncing.value = false;
  await vue.nextTick();
  assert.equal(badge(second.view), null);
  await second.view.onClose();
});

const keeps = "switching keeps the dashboard and calendar loaded and hidden; "
  + "the same page again is not remade";

test(keeps, async () => {
  const { view, leaf, ready } = open();

  await ready;
  await leaf.setViewState({ state: {} });
  await view.go("calendar");
  await view.go("dashboard");
  await view.go("calendar");
  assert.deepEqual(made, ["dashboard", "calendar"]);
  assert.deepEqual(unloaded, []);
  const shown = [...view.contentEl.shadowRoot.querySelectorAll(".ui-view__page")].map(e => e.isShown());
  assert.deepEqual(shown, [true]);
  assert.equal(view.contentEl.shadowRoot.querySelector(".ui-view__page").textContent, "calendar");
  assert.equal(view.getDisplayText(), "Calendar");
});

test("setState on the shown calendar with another view keeps its page object", async () => {
  const { view, leaf, ready } = open();

  await ready;
  await leaf.setViewState({ state: { page: "calendar" } });
  const calendar = view.state.calendar;
  calendar.area = "body";
  calendar.picked = "2026-11-06";
  const dashboard = view.state.dashboard, projects = view.state.projects;
  await leaf.setViewState({ state: { page: "calendar", calendar: { view: "month" } } });
  assert.equal(view.state.calendar, calendar);
  assert.equal(calendar.view, "month");
  assert.equal(calendar.area, "body");
  assert.equal(calendar.picked, "2026-11-06");
  assert.equal(view.state.dashboard, dashboard);
  assert.equal(view.state.projects, projects);
  assert.deepEqual(made, ["calendar"]);
});

test("a page step is a history step; a calendar week is not", async () => {
  const { view, leaf, ready } = open();

  await ready;
  await leaf.setViewState({ state: {} });
  await view.go("calendar");
  await view.go("calendar", { date: "2026-11-20" });
  assert.deepEqual(leaf.results.map(r => r.history), [undefined, true, false]);
});

test("opening a project is a history step; ← list too", async () => {
  const { view, leaf, ready } = open();

  await ready;
  await leaf.setViewState({ state: {} });
  await view.go("projects");
  await view.go("projects", { open: 1 });
  await view.go("projects", { open: null });
  assert.deepEqual(leaf.results.map(r => r.history), [undefined, true, true, true]);
  assert.equal(view.state.projects.open, null);
});

test("Cmd-click opens a new, unpinned app tab with a copy", async () => {
  const { view, leaf, opened, pinned, ready } = open();

  await ready;
  await leaf.setViewState({ state: {} });
  const isMod = Keymap.isModEvent;
  Keymap.isModEvent = () => true;
  await view.go("calendar", {}, new MouseEvent("click", { metaKey: true }));
  Keymap.isModEvent = isMod;
  assert.equal(opened.length, 1);
  const [type, s] = opened[0];
  assert.equal(type, "tab");
  assert.equal(s.type, "ui-app");
  assert.equal(s.state.page, "calendar");
  assert.deepEqual(pinned, []);
  assert.equal(view.state.page, "dashboard");
});

test("closing the tab unloads every page, hidden ones too", async () => {
  const { view, leaf, ready } = open();

  await ready;
  await leaf.setViewState({ state: { page: "calendar" } });
  await view.go("dashboard");
  await view.onClose();
  assert.deepEqual(unloaded.sort(), ["calendar", "dashboard"]);
});

test("closing while the initial state is being restored leaves the tab unmounted", async () => {
  const { view, ready } = open();
  await ready;
  const restoring = view.setState({ page: "calendar" }, {});
  await view.onClose();
  await restoring;
  assert.deepEqual(made, []);
  assert.equal(view.contentEl.childElementCount, 0);
});

test("two app tabs keep their own state: one's dashboard date isn't the other's", async () => {
  const a = open(), b = open();

  await a.ready;
  await b.ready;
  await a.leaf.setViewState({ state: { dashboard: { date: "2026-11-10" } } });
  assert.equal(a.view.state.dashboard.date, "2026-11-10");
  assert.equal(b.view.state.dashboard.date, null);
});

test("the calendar saves the repeats setting with the workspace", async () => {
  const { view, leaf, saves, ready } = open();

  await ready;
  await leaf.setViewState({ state: { page: "calendar", calendar: {
    view: "month", taskList: "pool", showDone: true, showRepeats: false,
    date: "2026-12-09",
  } } });
  assert.deepEqual(view.getState().calendar, { date: "2026-12-09", view: "month",
    showDone: true, showSkipped: true, tab: "tasks", taskList: "pool", taskStatus: "active", recurrence: "any", taskArea: null, showRepeats: false,
    backlogOpen: false });
  await vue.nextTick();
  const before = saves.length;
  view.state.calendar.area = "body";
  view.state.calendar.picked = "2026-11-06";
  await vue.nextTick();
  assert.equal(saves.length, before);
  view.state.calendar.showRepeats = true;
  await vue.nextTick();
  assert.equal(saves.length, before + 1);
});

// the workspace openUi sees: its app leaves, the leaves it makes, what it reveals
function workspace(leaves) {
  const made = [], revealed = [];
  const leaf = () => {
    const l = {
      pinned: false, state: null, states: [], went: [],
      setPinned(p) { this.pinned = p; },
      async setViewState(s) { this.state = s; this.states.push(s); },
    };
    l.view = Object.assign(Object.create(UiView.prototype), { go: (...a) => l.went.push(a) });
    return l;
  };
  for (const l of leaves) Object.assign(l, leaf(), l);
  setApp({ workspace: {
    getLeavesOfType: t => (t === "ui-app" ? leaves : []),
    getLeaf: () => { const l = leaf(); made.push(l); return l; },
    revealLeaf: async l => { revealed.push(l); },
  } });
  return { made, revealed };
}

test("openUi: the newest app tab, else one new pinned tab", async () => {
  const old = { activeTime: 1 }, recent = { activeTime: 5 };
  let w = workspace([old, recent]);

  assert.equal(await openUi("calendar"), recent);
  assert.deepEqual(w.made, []);
  assert.deepEqual(w.revealed, [recent]);
  assert.deepEqual(recent.went, [["calendar", {}]]);

  w = workspace([]);
  const leaf = await openUi();
  assert.deepEqual(w.made, [leaf]);
  assert.equal(leaf.pinned, true);
  assert.equal(leaf.state.type, "ui-app");
  assert.deepEqual(leaf.went, []);

  // a page on a fresh tab: built in one call, so there is no dashboard step to go Back to
  w = workspace([]);
  const fresh = await openUi("calendar", { view: "month" });
  assert.deepEqual(fresh.states, [{
    type: "ui-app", active: true, state: { page: "calendar", calendar: { view: "month" } },
  }]);
  assert.deepEqual(fresh.went, []);

  w = workspace([recent]);
  const extra = await openUi("calendar", {}, true);
  assert.deepEqual(w.made, [extra]);
  assert.equal(extra.pinned, false);
});

test("the drawer: Projects, Finance, Shop, Supplies, Medication, Food, then ⚙ Settings; ↗ opens a tab", async () => {
  const { mount } = await import("@vue/test-utils");
  const PageNavigation = (await import("#/app/tab/PageNavigation/index.vue")).default;
  const w = workspace([]);
  const went = [];
  const shell = mount(PageNavigation, { global: { provide: { ui: {
    state: { page: "dashboard" }, go: async (...a) => { went.push(a); },
  } } } });

  assert.equal(shell.find(".ui-drawer").exists(), false);
  await shell.findAll(".ui-btn--rail").at(-1).trigger("click");
  const rows = shell.findAll(".ui-menu__row .ui-grow");

  assert.deepEqual(rows.map(r => r.findAll("span").at(-1).text()),
    ["Projects", "Finance", "Shop", "Supplies", "Medication", "Food", "Settings"]);
  assert.match(rows.at(-1).text(), /⚙/);
  await shell.find(".ui-menu__open-tab").trigger("click");
  await new Promise(r => setTimeout(r));
  assert.equal(w.made.length, 1);
  assert.equal(w.made[0].pinned, false);
  assert.equal(w.made[0].state.state.page, "projects");

  await rows[0].trigger("click");
  assert.deepEqual(went.map(a => a[0]), ["projects"]);
  assert.equal(shell.find(".ui-drawer").exists(), false);
});


test("Finance route loads its ledger into the Vue page; closing removes its subscriptions", async () => {
  const { vault } = await import("./stubs/vault.mjs");
  const { app } = vault();
  const listeners = new Set();
  const on = (_name, fn) => { listeners.add(fn); return { off: () => listeners.delete(fn) }; };
  Object.assign(app.vault, { on });
  Object.assign(app.metadataCache, { on });
  app.vault.adapter.list = async () => ({ files: [] });
  const { view, leaf, ready } = open();
  app.workspace = leaf.app.workspace;
  app.workspace.on = on;
  await ready;
  await leaf.setViewState({ state: { page: "finance" } });
  await new Promise(r => setTimeout(r));
  assert.match(view.contentEl.shadowRoot.querySelector(".ui-fin .ui-empty").textContent, /The ledger is empty/);
  const card = view.contentEl.shadowRoot.querySelector(".ui-card");
  assert.ok(card.classList.contains("ui-card--hero"));
  assert.ok(card.querySelector(".ui-card__body > .ui-fin"));
  assert.equal(view.contentEl.shadowRoot.querySelector("h2").textContent, "Finance");
  assert.ok(listeners.size > 0);
  await view.onClose();
  assert.equal(listeners.size, 0);
});

async function mountFinance(Finance, provide = {}) {
  const { mount, flushPromises } = await import("@vue/test-utils");
  const workspace = app.workspace;
  const host = vault().app;
  host.workspace = { ...workspace, on: () => ({}) };
  host.vault.on = host.metadataCache.on = () => ({});
  host.vault.adapter.list = async () => ({ files: [] });
  const wrapper = mount(Finance, { global: { provide } });
  await flushPromises();
  return wrapper;
}

test("dashboard links select Vue pages even when their old notes do not exist", async () => {
  const { mount } = await import("@vue/test-utils");
  const Finance = (await import("#/widgets/finance/ui/index.vue")).default;
  const { MarketCard } = await import("#/widgets/market/index.js");
  const { useShoppingListStore } = await import("#/entities/product/index.js");
  const shoppingListStore = useShoppingListStore();
  shoppingListStore.entries = {};
  const went = [], notes = [];
  setApp({ metadataCache: { getFirstLinkpathDest: () => null }, workspace: {
    getActiveViewOfType: () => null, openLinkText: (...args) => notes.push(args),
  } });
  for (const [Component, label, page] of [
    [Finance, "open finance", "finance"],
    [MarketCard, "supplies", "supplies"],
  ]) {
    const provide = { ui: { go: (...args) => went.push(args) } };
    const w = Component === Finance ? await mountFinance(Finance, provide)
      : mount(Component, { props: { today: "2026-11-05" }, global: { provide } });
    const button = w.findAll("button").find(b => b.text().includes(label));
    await button.trigger("click");
    await button.trigger("click", { mod: true });
    assert.deepEqual(went.splice(0).map(([p, params, e]) => [p, params, !!e.mod]),
      [[page, {}, false], [page, {}, true]]);
    w.unmount();
  }
  assert.deepEqual(notes, []);
});

test("a standalone Finance widget opens its Vue page, Cmd-click in another tab", async () => {
  const { mount } = await import("@vue/test-utils");
  const Finance = (await import("#/widgets/finance/ui/index.vue")).default;
  const recent = { activeTime: 1 }, w = workspace([recent]);
  const widget = await mountFinance(Finance);
  await widget.find("button").trigger("click");
  await widget.find("button").trigger("click", { mod: true });
  await new Promise(r => setTimeout(r));
  assert.deepEqual(recent.went, [["finance", {}]]);
  assert.equal(w.made[0].state.state.page, "finance");
  assert.equal(w.made[0].pinned, false);
  widget.unmount();
});


test("Medication route follows database replacement and marks through one store", async t => {
  const { testDatabase } = await import("./stubs/database.mjs");
  const { seedCourses, readCourses } = await import("./stubs/courses.mjs");
  const { Course } = await import("#/entities/course/model/course.js");
  const { DATABASE } = await import("#/shared/config/index.js");
  const { flushPromises } = await import("@vue/test-utils");
  window.moment = () => ({ format: () => "2026-11-13" });
  const { app, files, image } = await testDatabase(t);
  const { database } = await import("#/shared/db/connection.js");
  const empty = image();
  await seedCourses({ 1: {
    start: "2026-11-13", meds: [{ name: "Тест", code: "ТЕ", times: ["morning", "evening"], ranges: [{ from: 1, to: 2 }] }],
    notes: "", marks: {}, dayNotes: {},
  } });
  const populated = image();
  files[DATABASE] = empty;
  await database.refresh();
  const { view, leaf, ready } = open();
  app.workspace = leaf.app.workspace;
  document.body.append(view.contentEl);
  await ready;
  await leaf.setViewState({ state: { page: "meds" } });
  await flushPromises();
  assert.equal(view.contentEl.shadowRoot.querySelector("h2").textContent, "Medication");
  assert.match(view.contentEl.shadowRoot.textContent, /No courses yet/);
  files[DATABASE] = populated;
  await database.refresh();
  await flushPromises();
  assert.equal(view.contentEl.shadowRoot.querySelectorAll(".ui-meds__chip").length, 2);
  view.contentEl.shadowRoot.querySelector(".ui-meds__chip").click();
  await flushPromises();
  assert.equal((await readCourses())[1].marks["2026-11-13"]["ТЕ☀️"], "✅");
  assert.equal(view.contentEl.shadowRoot.querySelector(".ui-meds__chip").dataset.mark, "✅");
  await view.go("projects");
  const read = t.mock.method(Course, "all");
  files[DATABASE] = empty;
  await database.refresh();
  await flushPromises();
  assert.equal(read.mock.callCount(), 1);
  await view.onClose();
  view.contentEl.remove();
});
