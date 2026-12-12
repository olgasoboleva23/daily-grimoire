import { Collection } from "#/shared/db/collection.js";
import { addDays } from "#/shared/lib/dates.js";
import { nextId } from "#/shared/lib/ids.js";

const table = "weight_measurements";
const columns = ["date", "kg"];
const orderBy = ["date", "rowid"];

// Older journals can contain multiple measurements on a date. Their insertion order
// matches the original file, including which record supplies the latest value.
export const readWeightWindow = (from, to) => Collection.read(({ select }) => {
  const newest = { columns, orderBy: ["-date", "-rowid"], limit: 1 };
  const [latest] = select(table, newest);

  if (!latest) return [];
  const rows = select(table, { columns, orderBy, between: ["date", from, to] });
  const [prior] = select(table, { ...newest, atMost: ["date", addDays(latest.date, -7)] });

  for (const row of [prior, latest]) {
    if (row && !(row.date >= from && row.date <= to)) rows.push(row);
  }

  return rows.sort((a, b) => a.date.localeCompare(b.date));
});

/** @returns {Promise<{ date: string, kg: number }[]>} */
export const readWeightHistory = () =>
  Collection.read(({ select }) => select(table, { columns, orderBy }));

export function saveMeasurement(date, kg) {
  return Collection.write("weight", ({ select, insert, update }) => {
    const [existing] = select(table, {
      columns: ["id"], where: { date }, orderBy: ["rowid"], limit: 1,
    });

    if (existing) return update(table, { kg }, { id: existing.id }) === 1;

    const id = nextId("w", select(table, { columns: ["id"] }).map(row => row.id));
    insert(table, { id, date, kg });
    return true;
  });
}
