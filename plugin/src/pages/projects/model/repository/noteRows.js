// Journal targets can outlive their stage or task. Keep their original kind and ID.
import { eq, sql } from "drizzle-orm";
import { project_notes as notes } from "#/shared/db/tables.js";

export function readProjectNotes(orm, id) {
  const rows = orm.select().from(notes).where(id === undefined ? undefined : eq(notes.id, id))
    .orderBy(sql`rowid`).all();

  return Object.fromEntries(rows.map(({ id: key, owner_id, owner_kind, target_id, target_kind,
    ...fields }) => [key, {
    ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)),
    owner: owner_id === null ? null : { kind: owner_kind, id: owner_id },
    target: { kind: target_kind, id: target_id },
  }]));
}

export function saveProjectNote(orm, id, record) {
  const { owner, target, title = null, text = null, link = null, at = null } = record;
  const fields = { owner_kind: owner?.kind ?? null, owner_id: owner?.id ?? null,
    target_kind: target.kind, target_id: target.id, title, text, link, at };

  orm.insert(notes).values({ id, ...fields })
    .onConflictDoUpdate({ target: notes.id, set: fields }).run();
}
