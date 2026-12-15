// Each row represents a plan, completion or skip.
import { eq } from "drizzle-orm";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { task_occurrences as occurrences } from "#/shared/db/tables.js";

export class TaskOccurrence extends RecordModel {
  static table = occurrences;
  static scope = "tasks";
  static all() {
    return this.read(() => this.select()
      .orderBy(occurrences.position, occurrences.id).all());
  }

  static copies(id) {
    return this.read(() => this.select().where(eq(occurrences.task_id, id))
      .orderBy(occurrences.position, occurrences.id).all());
  }
}
