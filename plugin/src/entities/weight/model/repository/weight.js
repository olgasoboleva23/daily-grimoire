import { between, desc, eq, lte, sql } from "drizzle-orm";
import { Collection } from "#/shared/db/collection.js";
import { weight_measurements as weights } from "#/shared/db/tables.js";
import { addDays } from "#/shared/lib/dates.js";
import { nextRecordId } from "#/shared/db/query.js";

const columns = { date: weights.date, kg: weights.kg };
const rowid = sql`rowid`;

// Older journals can contain multiple measurements on a date. Their insertion order
// matches the original file, including which record supplies the latest value.
export const readWeightWindow = (from, to) => Collection.read(({ orm }) => {
  const newest = where => orm.select(columns).from(weights).where(where)
    .orderBy(desc(weights.date), desc(rowid)).limit(1).get();
  const latest = newest();

  if (!latest) return [];
  const rows = orm.select(columns).from(weights).where(between(weights.date, from, to))
    .orderBy(weights.date, rowid).all();
  const prior = newest(lte(weights.date, addDays(latest.date, -7)));

  for (const row of [prior, latest]) {
    if (row && !(row.date >= from && row.date <= to)) rows.push(row);
  }

  return rows.sort((a, b) => a.date.localeCompare(b.date));
});

/** @returns {Promise<{ date: string, kg: number }[]>} */
export const readWeightHistory = () => Collection.read(({ orm }) =>
  orm.select(columns).from(weights).orderBy(weights.date, rowid).all());

export function saveMeasurement(date, kg) {
  return Collection.write("weight", ({ orm }) => {
    const existing = orm.select({ id: weights.id }).from(weights).where(eq(weights.date, date))
      .orderBy(rowid).limit(1);
    const updated = orm.update(weights).set({ kg }).where(eq(weights.id, existing))
      .returning({ id: weights.id }).get();

    if (!updated)
      orm.insert(weights).values({ id: nextRecordId(orm, weights, "w"), date, kg }).run();

    return true;
  });
}
