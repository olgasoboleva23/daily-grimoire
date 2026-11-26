// Read the courses and order their tabs for the Medication page.
import { todayYmd } from "#/shared/lib/dates.js";
import { Course, readCourses } from "#/entities/course/index.js";
import * as meds from "../../lib/meds.js";

export async function loadCourses() {
  const records = await readCourses();

  return Object.fromEntries(Object.entries(records)
    .map(([id, record]) => [id, new Course(record, id)]));
}

export async function loadMeds() {
  const courses = await loadCourses(), today = todayYmd();

  return { list: meds.courseList(courses, today), courses, today };
}
