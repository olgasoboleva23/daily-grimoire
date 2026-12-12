// Pick a medication course for editing. A single course opens directly.
import { t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { Search } from "#/shared/ui/Search/index.ts";
import { app } from "#/shared/host/index.js";
import * as meds from "../lib/meds.js";
import { useCourseStore } from "#/entities/course/index.js";
import { todayYmd } from "#/shared/lib/dates.js";

export async function pickCourse() {
  const courses = meds.courseList(useCourseStore().courses, todayYmd());
  const list = courses.filter(c => !c.archived);

  if (!list.length) {
    say(courses.length ? t("widgets.meds.allArchived") : t("widgets.meds.noCourse"));
    return null;
  }

  if (list.length === 1) return list[0].id;
  const course = await Search.pick(app, t("widgets.meds.which"),
    q => list.filter(c => c.label.toLowerCase().includes(q.trim().toLowerCase())),
    (c, el) => void el.createDiv({ text: c.label }));

  return course?.id ?? null;
}
