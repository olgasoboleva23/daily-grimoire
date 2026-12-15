import "./stubs/dom.mjs";
import { setMaster } from "./stubs/task-data.mjs";
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { app, setApp } from "#/shared/host/index.js";

let VueHost, defineComponent, h, nextTick;
// an app whose events the test fires: on(name, fn) → a ref; fire(name, …args)
const events = () => {
  const fns = {};
  const on = (name, fn) => { (fns[name] ??= new Set()).add(fn); return { off: () => fns[name].delete(fn) }; };
  return { on, fire: (name, ...args) => [...(fns[name] ?? [])].forEach(fn => fn(...args)) };
};
const bus = events();
before(async () => {
  // Obsidian's own: shown unless it or a parent is marked hidden here, or has no box (display: contents)
  HTMLElement.prototype.isShown = function () { return !this.closest("[data-hidden]") && this.style.display !== "contents"; };
  const api = { index: { initialized: true }, page: () => ({ date: "note date" }), date: day => day };
  setApp({ workspace: bus, metadataCache: bus, vault: bus, plugins: { plugins: { dataview: { api } } } });
  const { Component } = await import("obsidian");
  const { useVueApp } = await import("#/shared/lib/vueApp.ts");
  const { default: Widget } = await import("#/shared/ui/UiWidget.vue");
  // what a page does: UiWidget on an element, owned by an Obsidian component
  VueHost = class extends Component {
    constructor(el, definition) { super(); Object.assign(this, { el, definition }); }
    get state() { return this.widget.state; }
    refresh() { return this.widget.refresh(); }
    onload() {
      const { view, button, provide, ...props } = this.definition;
      this.mounted = useVueApp(this, this.el, defineComponent({
        setup: () => () => h(Widget, { ...props, ref: w => { if (w) this.widget = w; } }, {
          default: state => h(view, { state }), button: button && (() => h(button)),
        }),
      }), { provide });
    }
  };
  ({ defineComponent, h, nextTick } = await import("vue"));
});

// a view that shows state.data.n (the host draws the error and the placeholder)
const View = () => defineComponent({
  props: { state: Object },
  setup: p => () => h("b", p.state.error ? `err ${p.state.error}` : p.state.data ? String(p.state.data.n) : "…"),
});
// a load the test lets go: loads[i].ok(data) / .fail(error)
const slow = () => {
  const loads = [];
  return { loads, load: () => new Promise((ok, fail) => loads.push({ ok, fail })) };
};
const mount = (opts, el = document.body.appendChild(document.createElement("div"))) => {
  const host = new VueHost(el, { view: View(), ...opts });
  host.load();
  return { host, el };
};
const settle = async () => { for (let i = 0; i < 3; i++) await nextTick(); };

test("widgets follow their own dashboard's date and keep the note date outside the dashboard", async t => {
  const { ref } = await import("vue");
  const first = ref("2026-11-01"), second = ref("2026-11-02");
  const widget = dashboardDate => {
    const seen = [];
    const load = ({ day, dv }) => {
      seen.push([day, dv.current().date]);
      return { n: seen.length };
    };
    const { host } = mount({ load, provide: dashboardDate ? { dashboardDate } : {} });
    t.after(() => host.unload());
    return seen;
  };
  const a = widget(first), b = widget(second), standalone = widget();
  first.value = "2026-11-03";
  await settle();
  assert.deepEqual(a, [["2026-11-01", "2026-11-01"], ["2026-11-03", "2026-11-03"]]);
  assert.deepEqual(b, [["2026-11-02", "2026-11-02"]]);
  assert.deepEqual(standalone, [[undefined, "note date"]]);
});

test("a load overtaken by a newer one doesn't put its old data in", async () => {
  const s = slow(), { host, el } = mount({ load: s.load });
  const second = host.refresh();
  s.loads[1].ok({ n: 2 }); await second;
  s.loads[0].ok({ n: 1 }); await settle();
  assert.equal(el.textContent, "2");
  host.unload();
});

test("a load that ends after the block went writes nothing, and Vue is unmounted", async () => {
  const s = slow(), { host, el } = mount({ load: s.load });
  host.unload();
  s.loads[0].ok({ n: 1 }); await settle();
  assert.equal(host.state.data, null);
  assert.equal(el.innerHTML, "");
});

test("an error shows with retry, which loads again", async () => {
  const s = slow(), { host, el } = mount({ load: s.load });
  const quiet = console.error; console.error = () => {};
  s.loads[0].fail(new Error("Weight.md is broken")); await settle();
  console.error = quiet;
  assert.equal(el.textContent, "⚠ couldn't draw: Weight.md is brokenretry");   // the host's own UiFailed
  el.querySelector("button").click();
  s.loads[1].ok({ n: 3 }); await settle();
  assert.equal(el.textContent, "3");
  host.unload();
});

test("a Dataview change reloads it; a hidden block only once it shows", async () => {
  const s = slow(), { host, el } = mount({ load: s.load, dataview: ["x.md"] });
  s.loads[0].ok({ n: 1 }); await settle();
  el.dataset.hidden = "1";
  bus.fire("dataview:metadata-change", "update", { path: "x.md" });
  assert.equal(s.loads.length, 1);
  delete el.dataset.hidden;
  bus.fire("active-leaf-change");
  assert.equal(s.loads.length, 2);
  host.unload();
});

test("a card's block without a box of its own (display: contents) counts as shown", async () => {
  const el = document.body.appendChild(document.createElement("div"));
  el.style.display = "contents";
  const s = slow(), { host } = mount({ load: s.load, dataview: ["x.md"] }, el);
  s.loads[0].ok({ n: 1 }); await settle();
  bus.fire("dataview:metadata-change", "update", { path: "x.md" });
  assert.equal(s.loads.length, 2);
  host.unload();
});

test("a card: its placeholder until the first data, then the view inside it", async () => {
  const s = slow(), el = document.body.appendChild(document.createElement("div"));
  const { host } = mount({ load: s.load, card: { title: "Weight" } }, el);
  await settle();
  assert.ok(el.querySelector(".ui-card .ui-card__body .ui-card__skeleton"));
  s.loads[0].ok({ n: 4 }); await settle();
  assert.equal(el.querySelector(".ui-card__body").textContent, "4");
  assert.equal(el.querySelector(".ui-card__title-inner").textContent, "Weight");
  host.unload();
});

test("dashboard loading ends after its last current widget draws, fails or closes", async () => {
  const dashboardLoads = new Set();
  const first = slow(), second = slow(), provide = { dashboardLoads };
  const a = mount({ load: first.load, provide }), b = mount({ load: second.load, provide });
  first.loads[0].ok({ n: 1 }); second.loads[0].ok({ n: 2 }); await settle();
  const firstRun = a.host.refresh(), secondRun = b.host.refresh();
  assert.equal(dashboardLoads.size, 2);
  const newer = b.host.refresh();
  second.loads[1].ok({ n: 7 }); await secondRun;
  first.loads[1].ok({ n: 3 }); await firstRun;
  assert.equal(a.el.textContent, "3");
  assert.equal(dashboardLoads.size, 1);
  second.loads[2].ok({ n: 5 }); await newer;
  assert.equal(b.el.textContent, "5");
  assert.equal(dashboardLoads.size, 0);
  const failing = a.host.refresh();
  const quiet = console.error; console.error = () => {};
  try { first.loads[2].fail(new Error("disk")); await failing; } finally { console.error = quiet; }
  assert.match(a.el.textContent, /disk/);
  assert.equal(dashboardLoads.size, 0);
  void b.host.refresh();
  assert.equal(dashboardLoads.size, 1);
  b.host.unload(); a.host.unload();
  assert.equal(dashboardLoads.size, 0);
});

test("the view gets retry by inject: it loads again", async () => {
  const { inject } = await import("vue");
  const Again = defineComponent({
    props: { state: Object },
    setup() { const retry = inject("retry"); return () => h("button", { onClick: retry }, "again"); },
  });
  const s = slow(), el = document.body.appendChild(document.createElement("div"));
  const host = new VueHost(el, { view: Again, load: s.load });
  host.load();
  s.loads[0].ok({ n: 1 }); await settle();
  el.querySelector("button").click();
  assert.equal(s.loads.length, 2);
  host.unload();
});

test("a card's button goes next to its title", async () => {
  let added = 0;
  const Plus = defineComponent({ setup: () => () => h("button", { onClick: () => added++ }, "+") });
  const s = slow(), el = document.body.appendChild(document.createElement("div"));
  const host = new VueHost(el, { view: View(), load: s.load, card: { title: "Market" }, button: Plus });
  host.load(); await settle();
  el.querySelector(".ui-card__title-inner + button").click();
  assert.equal(added, 1);
  host.unload();
});

test("follows: false loads once: a Dataview change doesn't reload it", async () => {
  const s = slow(), { host } = mount({ load: s.load, follows: false });
  s.loads[0].ok({ n: 1 }); await settle();
  bus.fire("dataview:metadata-change", "update", { path: "x.md" });
  assert.equal(s.loads.length, 1);
  host.unload();
});

test("an error inside the view (a chart that fails to draw, async) shows the error with retry", async () => {
  const { onMounted } = await import("vue");
  const Broken = defineComponent({
    props: { state: Object },
    setup() { onMounted(async () => { await Promise.resolve(); throw new Error("no chart"); }); return () => h("i"); },
  });
  const s = slow(), el = document.body.appendChild(document.createElement("div"));
  const host = new VueHost(el, { view: Broken, load: s.load });
  const quiet = console.error; console.error = () => {};
  host.load();
  s.loads[0].ok({ n: 1 }); await settle(); await new Promise(r => setTimeout(r)); await settle();
  console.error = quiet;
  assert.equal(host.state.error, "no chart");
  assert.match(el.textContent, /couldn't draw: no chart/);
  host.unload();
});

test("watches: a widget reloads for a change in its own files only", async () => {
  const s = slow(), el = document.body.appendChild(document.createElement("div"));
  const host = new VueHost(el, { view: View(), load: s.load, watches: ["00 System/Data/Weight.md"] });
  host.load();
  s.loads[0].ok({ n: 1 }); await settle();
  bus.fire("dataview:metadata-change", "update", { path: "00 System/Data/Tasks/Master.md" });
  assert.equal(s.loads.length, 1);
  bus.fire("modify", { path: "00 System/Data/Weight.md" });
  assert.equal(s.loads.length, 2);
  host.unload();
});

test("watches: the task files reload it from the plugin's store, at once, not through Dataview", async () => {
  const { useTaskStore } = await import("#/entities/task/index.js");
  const taskStore = useTaskStore();
  const s = slow(), el = document.body.appendChild(document.createElement("div"));
  const host = new VueHost(el, { view: View(), load: s.load, stores: [() => taskStore.occurrences] });
  host.load();
  s.loads[0].ok({ n: 1 }); await settle();
  bus.fire("dataview:metadata-change", "update", { path: "00 System/Data/Tasks/Master.md" });
  assert.equal(s.loads.length, 1);
  setMaster("- [ ] a"); await settle();
  assert.equal(s.loads.length, 2);
  host.unload();
});

test("a widget reading a folder starts before Dataview and follows the vault's events", async () => {
  const s = slow();
  const index = app.plugins.plugins.dataview.api.index;

  index.initialized = false;
  const { host } = mount({ load: s.load, watches: ["Ledger/"] });
  try {
    assert.equal(s.loads.length, 1);
    s.loads[0].ok({ n: 1 }); await settle();
    bus.fire("modify", { path: "Notes/Today.md" });
    assert.equal(s.loads.length, 1);
    bus.fire("modify", { path: "Ledger/2026-11.md" });
    assert.equal(s.loads.length, 2);
  } finally {
    host.unload();
    index.initialized = true;
  }
});

test("a watched JSON file (Dataview doesn't index it) reloads on the vault's own events, another doesn't", async () => {
  const s = slow(), { host } = mount({ load: s.load, watches: ["x/rules.json"] });
  s.loads[0].ok({ n: 1 }); await settle();
  bus.fire("modify", { path: "x/other.json" });
  assert.equal(s.loads.length, 1);
  bus.fire("modify", { path: "x/rules.json" });
  assert.equal(s.loads.length, 2);
  host.unload();
});

test("a theme change redraws visible widgets and catches up a kept hidden widget when shown", async () => {
  const s = slow(), { host, el } = mount({ load: s.load });
  s.loads[0].ok({ n: 1 }); await settle();
  bus.fire("ui:theme");
  assert.equal(s.loads.length, 2);
  s.loads[1].ok({ n: 2 }); await settle();
  el.dataset.hidden = "1";
  bus.fire("ui:theme");
  assert.equal(s.loads.length, 2);
  delete el.dataset.hidden;
  bus.fire("ui:page");
  assert.equal(s.loads.length, 3);
  host.unload();
  bus.fire("ui:theme");
  assert.equal(s.loads.length, 3);
});
