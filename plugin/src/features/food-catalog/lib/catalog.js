// Recipes, viewers and Food tabs share the catalog projections of the same saved rows.
import { Store } from "#/shared/lib/store.js";
import { settingsStore } from "#/shared/config/index.js";
import { Product, useProductCatalogStore } from "#/entities/product/index.js";
import { useFoodSettingsStore } from "#/entities/food-log/index.js";
import { Dish, useDishStore } from "#/entities/dish/index.js";

const store = new Store({
  state: {},
  getters: {
    history() {
      const products = useProductCatalogStore().products;
      const items = Product.foods(products, { includeDeleted: true });
      const food = useFoodSettingsStore().settings;

      return { items: items.map(item => ({ ...item, type: "food" })), dishes: useDishStore().dishes,
        marks: food.marks, taskId: food.task ?? null };
    },
    available({ history }) {
      return { ...history, items: history.items.filter(item => !item.deleted),
        dishes: history.dishes.filter(dish => !dish.record.deleted) };
    },
    recipes({ available }) {
      const types = new Set(settingsStore.dishTypes.map(type => type.key));
      const dishes = Dish.list(available).map(dish => ({
        ...dish.record, id: dish.id, ingredients: dish.ingredients, marks: dish.marks,
        missing: dish.missing, type: types.has(dish.type) ? dish.type : "",
      }));

      return { items: available.items, marks: available.marks, dishes };
    },
  },
});

export const foodCatalogStore = store.state;
