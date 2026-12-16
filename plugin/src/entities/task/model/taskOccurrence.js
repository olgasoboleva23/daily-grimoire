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

  static isOpen(row) { return !row.completed_on && !row.skipped_on; }

  // An inbox card gets a calendar row only when planned or completed.
  static needsOccurrence(row) { return !!(row.date || row.completed_on); }

  // Reordering alone does not invalidate an open editor or an undo.
  static matches(a, b) {
    if (!a || !b) return a === b;
    return a.id === b.id && a.task_id === b.task_id && a.parent === b.parent && a.date === b.date
      && a.completed_on === b.completed_on && a.skipped_on === b.skipped_on
      && (a.daytime ?? null) === (b.daytime ?? null);
  }

  constructor(row, task) {
    super(row, row.id);
    this.task = task;
  }

  get taskId() { return this.record.task_id; }
  get date() { return this.record.date; }
  get daytime() { return this.record.daytime ?? this.task.daytime; }
  get dayGroup() { return this.daytime ?? "any"; }
  get dayPosition() { return this.record.day_position ?? this.task.record.position ?? Infinity; }
  get parentId() { return this.record.parent; }
  get doneOn() { return this.record.completed_on; }
  get skippedOn() { return this.record.skipped_on; }
  get isOpen() { return TaskOccurrence.isOpen(this.record); }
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
