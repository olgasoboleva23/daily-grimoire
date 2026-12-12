import { Store } from "#/shared/lib/store.js";
import { DishOperations } from "../../operation/dish.js";
import { Dish } from "../dish.js";

class DishStore extends Store {
  constructor() {
    super({ state: { dishes: [] } });
  }

  watch() {
    Dish.watch(dishes => { this.state.dishes = dishes; },
      () => { this.state.dishes = []; }, () => DishOperations.readAll());
  }
}

const store = new DishStore();
store.watch();

export const useDishStore = () => store.state;
