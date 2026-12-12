import { courses } from "#/entities/course/model/repository/courses.js";
import { food } from "#/entities/food-log/model/repository/food.js";
import { Collection } from "#/shared/db/collection.js";

export const seedCourses = records => courses.edit(() => structuredClone(records));
export const readCourses = courses.all;
export const seedFoodSettings = record => food.edit(() => record);
export const readFoodSettings = () => Collection.read(({ orm }) => food.read(orm));
