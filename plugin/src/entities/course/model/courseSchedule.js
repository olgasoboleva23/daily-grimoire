import { RecordModel } from "#/shared/lib/recordModel.js";
import { course_schedules } from "#/shared/db/index.js";

export class CourseSchedule extends RecordModel {
  static scope = "courses";
  static table = course_schedules;
}
