import { RecordModel } from "#/shared/lib/recordModel.js";
import { project_stage_tasks } from "#/shared/db/index.js";

export class ProjectStageTask extends RecordModel {
  static scope = "projects";
  static table = project_stage_tasks;
}
