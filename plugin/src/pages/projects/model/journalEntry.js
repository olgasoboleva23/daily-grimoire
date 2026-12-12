// The owner and target remain separate even when a task or stage is removed.
import { DbModel } from "#/shared/db/dbModel.js";
import { notes } from "#/shared/db/tables.js";

export class JournalEntry extends DbModel {
  static table = notes;
  static scope = "projectNotes";

  static fields({ owner_kind, owner_id, target_kind, target_id, ...fields }) {
    return { ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)),
      owner: owner_id === null ? null : { kind: owner_kind, id: owner_id },
      target: { kind: target_kind, id: target_id } };
  }

  static readAll(orm) { return super.readAll(orm).map(row => this.fields(row)); }

  static find(id, transaction) {
    return this.read(orm => {
      const row = super.find(id, orm);

      return row && this.fields(row);
    }, transaction);
  }

  belongsTo(project) {
    return this.record.owner?.kind === "project" && this.record.owner.id === project;
  }
}
