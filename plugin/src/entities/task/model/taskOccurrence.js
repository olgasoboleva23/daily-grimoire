// Each row represents a plan, completion or skip.
import { diffDays } from "#/shared/lib/dates.js";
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

  constructor(row, task) {
    super(row, row.id);
    this.task = task;
  }

  matches(row) {
    return row?.id === this.id && row.task_id === this.taskId && row.parent === this.parentId
      && row.date === this.date && row.completed_on === this.doneOn
      && row.skipped_on === this.skippedOn;
  }

  get taskId() { return this.record.task_id; }
  get date() { return this.record.date; }
  get parentId() { return this.record.parent; }
  get doneOn() { return this.record.completed_on; }
  get skippedOn() { return this.record.skipped_on; }
  get isOpen() { return !this.doneOn && !this.skippedOn; }
  get isDone() { return !!this.doneOn; }
  get isSkipped() { return !!this.skippedOn; }
  get sourceKey() {
    return this.id == null ? `preview:${this.taskId}:${this.date}` : "occ:" + this.id;
  }

  // A child follows its parent's recurrence, even if it also repeats independently.
  get rule() { return this.parentId == null ? this.task.rule : null; }
  get isRecurring() { return !!this.rule; }
  get canSkip() { return this.isOpen && (this.isRecurring || this.parentId != null); }

  variantOffset = 0;
  get plannedVariant() {
    const { variants, currentVariant } = this.task;
    const index = variants.indexOf(currentVariant);

    return index < 0 ? currentVariant : variants[(index + this.variantOffset) % variants.length];
  }

  get text() { return this.isOpen ? this.task.title(this.plannedVariant) : this.task.name; }

  info(settings, app) { return this.task.info(settings, app, this); }

  canReorder(other) {
    return !!this.taskId && !!other.taskId && this.taskId !== other.taskId
      && this.parentId === other.parentId && this.task.dayGroup === other.task.dayGroup;
  }

  overdueDays(today) {
    return this.isOpen && this.date ? Math.max(0, diffDays(today, this.date)) : 0;
  }
  isOverdue(today) { return this.overdueDays(today) > 0; }

  static historyOf(list) {
    const by = new Map();

    for (const t of list) {
      const h = by.get(t.taskId) ?? { count: 0, last: "" }, on = t.doneOn ?? t.skippedOn ?? "";

      by.set(t.taskId, { count: h.count + 1, last: on > h.last ? on : h.last });
    }

    return by;
  }
}
