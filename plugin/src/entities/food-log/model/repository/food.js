// Stored food marks and the training task in food.json.
import { FoodSettings } from "../foodSettings.js";
import { FOOD_DATA } from "#/shared/config/index.js";
import { Collection, readJson } from "#/shared/vault/index.js";

export const food = new Collection(FOOD_DATA);

export const readFoodSettings = async () => new FoodSettings(await readJson(FOOD_DATA, {}));

export const readMarks = async () => (await readFoodSettings()).marks;
