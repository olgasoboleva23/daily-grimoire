// The order of cycle boundaries is preserved when a date changes.
import { Records } from "#/shared/db/records.js";
import { cycle_boundaries as table } from "#/shared/db/tables.js";

class CycleRepository extends Records {
  logFrom(records) { return records === null ? null : Object.values(records); }
}

export const cycles = new CycleRepository(table, "cycle");
