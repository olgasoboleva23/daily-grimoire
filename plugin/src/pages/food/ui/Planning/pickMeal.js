import { t } from "#/shared/i18n/index.js";
import { app } from "#/shared/host/index.js";
import { byName, findChoices } from "#/shared/lib/find.js";
import { Search } from "#/shared/ui/Search/index.ts";
import { useFoodCatalogStore } from "#/features/food-catalog/index.js";
import { FoodJournal } from "../../model/foodJournal.js";

const normalize = name => name.trim().toLowerCase().replaceAll("ё", "е");

export function pickMeal(previous = null) {
  const choices = [...new FoodJournal(useFoodCatalogStore().available).menu().values()]
    .filter(item => previous?.kind !== item.kind || previous.id !== item.id)
    .map(item => ({ item, name: normalize(item.name) }));

  return Search.pick(app, t("food.plan.search"), query => {
    const needle = normalize(query);

    if (!needle) return [];
    return findChoices(choices, needle).filter(c => !c.isNew)
      .sort((a, b) => Number(b.name.startsWith(needle)) - Number(a.name.startsWith(needle))
        || byName(a, b))
      .slice(0, 6).map(({ item }) => item);
  }, (item, el) => {
    el.createSpan({ text: item.name });
    el.createSpan({ cls: "ui-search__note", text: " · " + t(`food.plan.${item.kind}`) });
  });
}
