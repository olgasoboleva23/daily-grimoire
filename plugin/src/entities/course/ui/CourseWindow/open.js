// Opening a medication course's window (CourseWindow): New medication course (the command), then
// the Medication page in a new tab; Edit medication course (the command after the course is
// picked, the ✎ on its card) with its values as they are on disk now, so a course changed
// meanwhile is not overwritten. Resolve to what the window gives, null closed.
import { t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { openWindow } from "#/shared/ui/Window/index.ts";
import { openUi } from "#/shared/host/index.js";
import { CourseContract } from "../../contract/course.js";
import { CourseOperations } from "../../operation/course.js";
import CourseWindow from "./index.vue";

export async function openNewCourse() {
  const id = await openWindow(CourseWindow);

  if (id) await openUi("meds", {}, true);
  return id;
}

export async function openEditCourse(id) {
  const course = await CourseOperations.show(id);

  if (!course) return void say(t("widgets.course.missing"));
  const values = CourseContract.formValues(course.record);

  return openWindow(CourseWindow, { id, values, before: values });
}
