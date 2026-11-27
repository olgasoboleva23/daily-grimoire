// Pick a medication course for editing. A single course opens directly.
import { say } from "#/shared/ui/notice.js";
import { Search } from "#/shared/ui/Search/index.ts";
import { app } from "#/shared/host/index.js";
import * as meds from "../lib/meds.js";
import { readCourses } from "#/entities/course/index.js";
import { todayYmd } from "#/shared/lib/dates.js";

export async function pickCourse() {
  const list = meds.courseList(await readCourses(), todayYmd());

  if (!list.length) {
    say("no medication course yet");
    return null;
  }

  if (list.length === 1) return list[0].id;
  const course = await Search.pick(app, "Which course…",
    q => list.filter(c => c.label.toLowerCase().includes(q.trim().toLowerCase())),
    (c, el) => void el.createDiv({ text: c.label }));

  return course?.id ?? null;
}
