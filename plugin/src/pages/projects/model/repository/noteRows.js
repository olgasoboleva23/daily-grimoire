// Journal references can outlive the record they address.
export function noteFields({ owner_kind, owner_id, target_kind, target_id, ...fields }) {
  return {
    ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)),
    owner: owner_id === null ? null : { kind: owner_kind, id: owner_id },
    target: { kind: target_kind, id: target_id },
  };
}

export function noteColumns({ owner, target, ...fields }) {
  if (owner !== undefined) {
    fields.owner_kind = owner?.kind ?? null;
    fields.owner_id = owner?.id ?? null;
  }

  if (target) {
    fields.target_kind = target.kind;
    fields.target_id = target.id;
  }

  return fields;
}
