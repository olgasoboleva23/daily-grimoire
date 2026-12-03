// The medication course records in courses.json.
import { Collection } from "#/shared/vault/index.js";
import { COURSES } from "#/shared/config/index.js";
import { Course } from "../course.js";

export const courses = new Collection(COURSES);

export async function readCourses() {
  const entries = await courses.entries();

  return Object.fromEntries(entries.map(([id, record]) => [id, new Course(record, id)]));
}

export const readCourse = courses.get;
