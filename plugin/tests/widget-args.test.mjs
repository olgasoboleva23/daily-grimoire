import "./stubs/dom.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mount } from "@vue/test-utils";
import { pageMap } from "#/app/pageMap.js";
import { JOURNALS_JSON, pages } from "#/shared/config/index.js";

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
    const journals = cards.find(card => card.load.name === "readJournals");
    assert.deepEqual(journals.watches, [JOURNALS_JSON]);
    const wrapped = Object.entries(pageMap).filter(([name]) => pages[name].widget);
    for (const def of [...cards, ...wrapped.map(([, def]) => def)])
      if (def.follows !== false)
        assert.ok(Array.isArray(def.watches) || def.stores?.length, def.load.name);
  } finally { page.unmount(); }
});
