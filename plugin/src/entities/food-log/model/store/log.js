import { Store } from "#/shared/lib/store.js";
import { FoodSettings } from "../foodSettings.js";
import { readFoodSettings } from "../../operation/food.js";

const defaults = new FoodSettings({});

class FoodSettingsStore extends Store {
  constructor() {
    super({ state: { settings: defaults } });
  }

  watch() {
    FoodSettings.watch(settings => { this.state.settings = settings; },
      () => { this.state.settings = defaults; }, readFoodSettings);
  }
}

const store = new FoodSettingsStore();
store.watch();

export const useFoodSettingsStore = () => store.state;

export const readMarks = () => store.state.settings.marks;
