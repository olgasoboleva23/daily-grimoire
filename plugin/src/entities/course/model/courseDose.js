import { RecordModel } from "#/shared/lib/recordModel.js";
import { course_doses } from "#/shared/db/index.js";

export class CourseDose extends RecordModel {
  static scope = "courses";
  static table = course_doses;
}
