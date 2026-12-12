import { RecordModel } from "#/shared/lib/recordModel.js";
import { course_marks } from "#/shared/db/index.js";

export class CourseMark extends RecordModel {
  static scope = "courses";
  static table = course_marks;
}
