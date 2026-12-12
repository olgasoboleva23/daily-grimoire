import { between, desc, lte } from "drizzle-orm";
import { RecordModel } from "#/shared/lib/recordModel.js";
import { weight_measurements as weights } from "#/shared/db/tables.js";
import { addDays } from "#/shared/lib/dates.js";

export class Measurement extends RecordModel {
  static scope = "weight";
  static table = weights;

  // Older journals can contain multiple measurements on a date. Their insertion order
  // matches the original file, including which record supplies the latest value.
  static readRange({ from, to }) {
    return Measurement.read(() => {
      const newest = where => Measurement.select().from(weights).where(where)
        .orderBy(desc(weights.date), desc(weights.id)).limit(1).get();
      const latest = newest();

      if (!latest) return [];
      const rows = Measurement.select().from(weights).where(between(weights.date, from, to))
        .orderBy(weights.date, weights.id).all();
      const prior = newest(lte(weights.date, addDays(latest.date, -7)));

      for (const row of [prior, latest]) {
        if (row && !(row.date >= from && row.date <= to)) rows.push(row);
      }

      return rows.sort((a, b) => a.date.localeCompare(b.date));
    });
  }

  /** @returns {Promise<{ id: number, date: string, kg: number }[]>} */
  static history() {
    return this.read(() => Measurement.select()
      .from(weights).orderBy(weights.date, weights.id).all());
  }
}
