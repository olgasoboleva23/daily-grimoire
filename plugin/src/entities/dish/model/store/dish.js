import { Store } from "#/shared/lib/store.js";
import { Dish } from "../dish.js";

const store = new Store({ state: { dishes: [] } });
Dish.watch(dishes => { store.state.dishes = dishes; }, () => { store.state.dishes = []; });

export const useDishStore = () => store.state;
