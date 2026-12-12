export const fixtureRows = records => Object.entries(records)
  .map(([id, fields]) => ({ ...fields, id: Number(id) }));

export function seedRecords(model, records) {
  return model.transaction(() => {
    model.delete().run();
    const rows = fixtureRows(records);
    if (rows.length) model.insert().values(rows).run();
    return true;
  });
}
