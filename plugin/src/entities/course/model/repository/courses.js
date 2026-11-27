// The medication course records in courses.json.
import { readJson, Collection } from "#/shared/vault/index.js";
import { COURSES } from "#/shared/config/index.js";
import { Course } from "../course.js";

export const courses = new Collection(COURSES);

export async function readCourses() {
  const records = await readJson(COURSES, {});

  return Object.fromEntries(Object.entries(records)
    .map(([id, record]) => [id, new Course(record, id)]));
}

export const readCourse = courses.get;
