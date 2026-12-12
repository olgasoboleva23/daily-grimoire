export const fixtureRows = records => Object.entries(records)
  .map(([id, fields]) => ({ ...fields, id: Number(id) }));

export function seedRecords(model, records) {
  return model.transaction(() => {
    model.delete(model.table).run();
    const rows = fixtureRows(records);
    if (rows.length) model.insert(model.table).values(rows).run();
    return true;
  });
}
