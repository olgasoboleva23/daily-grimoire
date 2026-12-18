import { RecordModel } from "#/shared/lib/recordModel.js";
import { course_day_notes } from "#/shared/db/index.js";

export class CourseDayNote extends RecordModel {
  static scope = "courses";
  static table = course_day_notes;
}
