// Something eaten, the food page's flows. ＋ on a day: a fuzzy search of the products and dishes
// (recently eaten first), or a new product / dish typed (its window first), then logged on that
// day. An eaten one's name: its own window (a product: Edit item; a dish: its form).
import { prepareFuzzySearch } from "obsidian";
import { app } from "#/shared/host/index.js";
import { FoodJournal } from "../model/foodJournal.js";
import { Search } from "#/shared/ui/Search/index.ts";
import { addDays, todayYmd } from "#/shared/lib/dates.js";
import { readFoodCatalog } from "#/features/food-catalog/index.js";
import { logEaten, readFoodFrequency, readMarks } from "#/entities/food-log/index.js";
import { readDish } from "#/entities/dish/index.js";
import { openEditItem, openNewProduct } from "#/entities/product/index.js";
import { openDishForm } from "#/features/edit-dish/index.js";

export async function addEaten(date) {
  const today = todayYmd();
  const [catalog, frequency] = await Promise.all([
    readFoodCatalog(), readFoodFrequency(addDays(today, -6), today),
  ]);
  const choices = new FoodJournal(catalog).choices(frequency);
  const pick = await Search.pick(app, "What was eaten…", query => {
    const q = query.trim();

    if (!q) return choices;
    const match = prepareFuzzySearch(q);

    return [...choices.filter(c => match([c.name, ...c.ingredients].join(" "))),
      { name: q, create: "product" }, { name: q, create: "dish" }];
  }, (c, el) => {
    const ingredients = c.kind === "dish" ? ` (${c.ingredients.join(", ")})` : "";
    el.createSpan({ text: c.create ? `+ new ${c.create}: ${c.name}`
      : `${c.kind === "dish" ? "🍲 " : ""}${c.name}${ingredients} ${c.icons}`.trim() });
  });

  if (!pick) return;
  let id = pick.id;

  if (pick.create === "product") id = await openNewProduct(pick.name, readMarks);
  if (pick.create === "dish") id = await openDishForm({ name: pick.name });
  if (id) await logEaten(date, id);
}

export async function editEaten(id) {
  if (id.startsWith("m")) return openEditItem(id, readMarks);
  const dish = await readDish(id);

  if (dish) return openDishForm({ ...dish, id });
}
