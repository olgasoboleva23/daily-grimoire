// The history buttons open the same viewer with the complete list for their card.
import "./stubs/dom.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { mount } from "@vue/test-utils";
import { vault } from "./stubs/vault.mjs";
import { testWindows } from "./stubs/windows.mjs";
import { cycleWidget } from "#/widgets/cycle/index.js";
import { weight } from "#/widgets/weight/index.js";
import { celestialMarket } from "#/widgets/market/index.js";
import { MARKET_NOTE, MARKET_RECORDS, WEIGHT } from "#/shared/config/index.js";

async function checkWindow(card, context, button, title, expected) {
  const windows = testWindows();
  const data = await card.load(context);
  const view = mount(card.view, { props: { state: { data } } });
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
const dataviewRows = rows => ({
  map: fn => dataviewRows(rows.map(fn)), where: fn => dataviewRows(rows.filter(fn)), array: () => rows,
});

test("Cycle dates shows every recorded boundary, including older cycles, newest first", async () => {
  vault();
  const dv = { current: () => ({ date: { toFormat: () => "2026-10-10" } }),
    page: () => ({ file: { lists: dataviewRows([
      { text: "end:: 2025-01-10" }, { text: "start:: 2026-10-01" }, { text: "start:: 2025-01-06" },
    ]) } }) };
  await checkWindow(cycleWidget, { dv }, "dates", "Cycle history", [
    ["2026-10-01", "Start"], ["2025-01-10", "End"], ["2025-01-06", "Start"],
  ]);
});

test("Weight list includes measurements older than its chart", async () => {
  const { app } = vault({ [WEIGHT]: "- 2026-10-10 61.5\n- 2025-02-01 60" });
  await checkWindow(weight, { app, dv: { page: () => null } }, "✦ list", "Weight history", [
    ["2026-10-10", "61.5 kg"], ["2025-02-01", "60 kg"],
  ]);
});

test("Market history keeps repeated purchases and past purchases of archived items", async () => {
  vault({ [MARKET_RECORDS]: JSON.stringify({ m1: { name: "Tea" }, m2: { name: "Pear", deleted: true } }),
    [MARKET_NOTE]: "- [x] m2 ✅ 2025-01-01\n- [x] m1 [completion:: 2026-02-01]\n- [x] m1 ✅ 2026-02-01\n- [ ] m3" });
  await checkWindow(celestialMarket, {}, "✦ history", "Market history", [
    ["2026-02-01", "Tea"], ["2026-02-01", "Tea"], ["2025-01-01", "Pear"],
  ]);
});

test("Market history can be opened before the first purchase", async () => {
  vault({ [MARKET_NOTE]: "- [ ] m3" });
  await checkWindow(celestialMarket, {}, "✦ history", "Market history", []);
});
