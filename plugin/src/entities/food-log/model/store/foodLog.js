// Read the current food settings for the journal and mark pickers.
import { FoodSettings } from "../foodSettings.js";
import { readFood } from "../repository/food.js";

export const readFoodSettings = async () => new FoodSettings(await readFood());

export const readMarks = async () => (await readFoodSettings()).marks;
