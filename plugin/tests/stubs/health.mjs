import { seedRecords } from "./records.mjs";
import { courses } from "#/entities/course/model/repository/courses.js";
import { food } from "#/entities/food-log/model/repository/food.js";
import { Collection } from "#/shared/db/collection.js";

export const seedCourses = records => seedRecords(courses, records);
export const readCourses = courses.all;
export const seedFoodSettings = record => Collection.write("food-settings", ({ orm }) => {
  food.save(orm, record);
  return true;
});
export const readFoodSettings = () => Collection.read(({ orm }) => food.read(orm));

export const productMeal = id => ({ kind: "product", id });
export const dishMeal = id => ({ kind: "dish", id });
