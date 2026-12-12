import "./stubs/dom.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mount } from "@vue/test-utils";
import { pageMap } from "#/app/pageMap.js";
import { weightRevision, journalRevision } from "#/entities/weight/index.js";
import { pages } from "#/shared/config/index.js";

test("every widget that follows the vault declares the files or stores that reload it", async () => {
  const { default: Dashboard } = await import("#/pages/dashboard/index.js");
  const { vault } = await import("./stubs/vault.mjs");
  const { app } = vault();
  app.vault.on = () => ({});
  window.moment = (await import("moment")).default;
  window.renderChart = async () => ({ destroy() {} });
  const page = mount(Dashboard, { props: { state: {} }, global: { stubs: { UiWidget: true } } });
  try {
    const cards = page.findAllComponents({ name: "UiWidget" }).map(w => w.props());
    const weight = cards.find(card => card.load.name === "loadWeight");
    assert.ok(weight.stores.includes(weightRevision));
    assert.ok(weight.stores.includes(journalRevision));
    const wrapped = Object.entries(pageMap).filter(([name]) => pages[name].widget);
    for (const def of [...cards, ...wrapped.map(([, def]) => def)])
      if (def.follows !== false)
        assert.ok(Array.isArray(def.watches) || def.stores?.length, def.load.name);
  } finally { page.unmount(); }
});
