import { RecordModel } from "#/shared/lib/recordModel.js";
import { project_links } from "#/shared/db/index.js";

export class ProjectLink extends RecordModel {
  static scope = "projects";
  static table = project_links;
}
