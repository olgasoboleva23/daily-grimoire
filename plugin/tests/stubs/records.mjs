export const fixtureRows = records => Object.entries(records)
  .map(([id, fields]) => ({ ...fields, id: Number(id) }));

export function seedRecords(model, records) {
  return model.transaction(transaction => {
    transaction.delete(model.table).run();
    const rows = fixtureRows(records);
    if (rows.length) transaction.insert(model.table).values(rows).run();
    return true;
  });
}
