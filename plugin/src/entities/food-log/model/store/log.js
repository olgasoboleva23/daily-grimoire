import { Store } from "#/shared/lib/store.js";
import { FoodSettings } from "../foodSettings.js";

const defaults = new FoodSettings({});
const store = new Store({ state: { settings: defaults } });
FoodSettings.watch(settings => { store.state.settings = settings; },
  () => { store.state.settings = defaults; });

export const useFoodSettingsStore = () => store.state;

export const readMarks = () => store.state.settings.marks;
