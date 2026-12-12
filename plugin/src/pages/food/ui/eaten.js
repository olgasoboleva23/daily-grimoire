// Something eaten, the food page's flows. ＋ on a day: a fuzzy search of the products and dishes
// (recently eaten first), or a new product / dish typed (its window first), then logged on that
// day. An eaten one's name: its own window (a product: Edit item; a dish: its form).
import { t } from "#/shared/i18n/index.js";
import { prepareFuzzySearch } from "obsidian";
import { app } from "#/shared/host/index.js";
import { FoodJournal } from "../model/foodJournal.js";
import { Search } from "#/shared/ui/Search/index.ts";
import { addDays, todayYmd } from "#/shared/lib/dates.js";
import { useFoodCatalogStore } from "#/features/food-catalog/index.js";
import { logEaten, readFoodFrequency, readMarks } from "#/entities/food-log/index.js";
import { openEditItem, openNewProduct } from "#/entities/product/index.js";
import { openDishForm } from "#/features/edit-dish/index.js";

const foodCatalogStore = useFoodCatalogStore();

export async function addEaten(date) {
  const today = todayYmd();
  const frequency = await readFoodFrequency(addDays(today, -6), today);
  const choices = new FoodJournal(foodCatalogStore.available).choices(frequency);
  const pick = await Search.pick(app, t("widgets.food.pick"), query => {
    const q = query.trim();

    if (!q) return choices;
    const match = prepareFuzzySearch(q);

    return [...choices.filter(c => match([c.name, ...c.ingredients].join(" "))),
      { name: q, create: "product" }, { name: q, create: "dish" }];
  }, (c, el) => {
    const ingredients = c.kind === "dish" ? ` (${c.ingredients.join(", ")})` : "";
    el.createSpan({ text: c.create ? t("widgets.food.newItem",
      { kind: t(`widgets.food.kinds.${c.create}`), name: c.name })
      : `${c.kind === "dish" ? "🍲 " : ""}${c.name}${ingredients} ${c.icons}`.trim() });
  });

  if (!pick) return;
  let id = pick.id;

  if (pick.create === "product") id = await openNewProduct(pick.name, readMarks);
  if (pick.create === "dish") id = await openDishForm({ name: pick.name });
  if (id) await logEaten(date, { kind: pick.create ?? pick.kind, id });
}

export const editEaten = id => openEditItem(id, readMarks);
