// The history buttons open the same viewer with the complete list for their card.
import "./stubs/dom.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { mount } from "@vue/test-utils";
import { vault } from "./stubs/vault.mjs";
import { loadMarketFiles } from "./stubs/market.mjs";
import { testWindows } from "./stubs/windows.mjs";
import cycleWidget from "#/widgets/cycle/ui/CycleWidget.vue";
import { loadCycle } from "#/widgets/cycle/lib/cycle.js";
import weight from "#/widgets/weight/ui/index.vue";
import celestialMarket from "#/widgets/market/ui/index.vue";
import { MARKET_LIST, MARKET_RECORDS } from "#/shared/config/index.js";

async function checkWindow(card, props, button, title, expected) {
  const windows = testWindows();
  const view = mount(card, { props });
  try {
    const trigger = view.findAll("button").find(b => b.text() === button);
    assert.ok(trigger, button);
    await trigger.trigger("click");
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

test("Weight list includes measurements older than its chart", async () => {
  vault();
  const { useWeightStore } = await import("#/entities/weight/index.js");
  const weightStore = useWeightStore();
  weightStore.entries = [{ date: "2026-10-10", kg: 61.5 }, { date: "2025-02-01", kg: 60 }];
  await checkWindow(weight, { today: "2026-10-10", journals: [] }, "✦ list", "Weight history", [
    ["2026-10-10", "61.5 kg"], ["2025-02-01", "60 kg"],
  ]);
});

test("Market history keeps repeated purchases and past purchases of archived items", async () => {
  const { files } = vault({ [MARKET_RECORDS]: JSON.stringify({ m1: { name: "Tea" }, m2: { name: "Pear", deleted: true } }),
    [MARKET_LIST]: JSON.stringify({ l1: {item: "m2", done: "2025-01-01"},
    l2: {item: "m1", done: "2026-02-01"},
    l3: {item: "m1", done: "2026-02-01"},
    l4: {item: "m3", done: null} }) });
  loadMarketFiles(files);
  await checkWindow(celestialMarket, { today: "2026-10-10" }, "✦ history", "Market history", [
    ["2026-02-01", "Tea"], ["2026-02-01", "Tea"], ["2025-01-01", "Pear"],
  ]);
});

test("Market history can be opened before the first purchase", async () => {
  const { files } = vault({ [MARKET_LIST]: JSON.stringify({ l1: {item: "m3", done: null} }) });
  loadMarketFiles(files);
  await checkWindow(celestialMarket, { today: "2026-10-10" }, "✦ history", "Market history", []);
});
