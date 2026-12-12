// Recipes, viewers and Food tabs share the catalog projections of the same saved rows.
import { Store } from "#/shared/lib/store.js";
import { useSettingsStore } from "#/shared/config/index.js";
import { useProductCatalogStore } from "#/entities/product/index.js";
import { useFoodSettingsStore } from "#/entities/food-log/index.js";
import { Dish, useDishStore } from "#/entities/dish/index.js";

const settingsStore = useSettingsStore();

class FoodCatalogStore extends Store {
  constructor() {
    const productCatalogStore = useProductCatalogStore();
    const foodSettingsStore = useFoodSettingsStore();
    const dishStore = useDishStore();

    super({
      state: {},
      getters: {
        history() {
          const food = foodSettingsStore.settings;

          return { items: productCatalogStore.allFoods, dishes: dishStore.dishes,
            marks: food.marks, taskId: food.task ?? null };
        },
        available({ history }) {
          return { ...history, items: productCatalogStore.foods,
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
  }
}

const store = new FoodCatalogStore();

export const useFoodCatalogStore = () => store.state;
