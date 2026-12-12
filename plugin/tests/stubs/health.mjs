import { RecordModel } from "#/shared/lib/recordModel.js";
import { FoodDay, FoodSettings, readFoodRange, readFoodSettings as selectSettings, saveMarks } from "#/entities/food-log/index.js";
import { food_settings } from "#/shared/db/tables.js";
import { eq } from "drizzle-orm";

export const seedFoodSettings = async record => {
  await saveMarks(new FoodSettings(record).marks);
  return FoodSettings.transaction(() => {
  RecordModel.updateTable(food_settings).set({ training_task_id: record.task ?? null }).where(eq(food_settings.id, 1)).run();
  return true;
  });
};
export const readFoodSettings = () => FoodSettings.read(() => selectSettings().record);
export const readLog = (from, to) => FoodDay.read(() => readFoodRange({ from, to }));

export const productMeal = (id, mealId) => ({ kind: "product", id, ...(mealId && { mealId }) });
export const dishMeal = (id, mealId) => ({ kind: "dish", id, ...(mealId && { mealId }) });
