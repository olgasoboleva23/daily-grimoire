// Add an existing or newly named item to the shopping list from the market or its command.
import { t as tr } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { app } from "#/shared/host/index.js";
import { dm } from "#/shared/lib/dates.js";
import { findChoices } from "#/shared/lib/find.js";
import { askValue } from "#/shared/ui/Window/index.ts";
import { Search } from "#/shared/ui/Search/index.ts";
import { marketCats } from "#/entities/product/index.js";
import { catLabel, readMarketChoices } from "../lib/market.js";
import { addToMarket } from "../scenario/addItem.js";

export async function addMarketItem() {
  const choices = await readMarketChoices();
  const search = q => findChoices(choices, q);
  const pick = await Search.pickGrouped(app, tr("planning.market.findOrAdd"), search, {
    groupOf: c => c.type,
    label: catLabel,
    note: c => {
      if (c.onList) return tr("planning.market.onList");
      return c.buys ? `×${c.buys} · ${dm(c.last)}` : tr("planning.market.notBought");
    },
  });

  if (!pick) return;
  if (pick.onList) return void say(tr("planning.market.alreadyOnList", { name: pick.name }));
  const type = pick.isNew ? await askValue({
    title: `✦ ${pick.name}`, name: tr("planning.market.category"), required: true,
    submit: tr("common.actions.add"),
    choices: marketCats.map(c => ({ label: c.label, value: c.type })),
  }) : pick.type;

  if (type) await addToMarket(pick.name, type, pick.id);
}
