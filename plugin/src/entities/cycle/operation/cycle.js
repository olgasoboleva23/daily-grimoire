// Add a dated boundary once and keep an edited boundary between its original neighbours.
import { eq } from "drizzle-orm";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { cycle_boundaries } from "#/shared/db/tables.js";
import * as contract from "../contract/cycle.js";
import { CycleBoundary } from "../model/cycleBoundary.js";
import { cycleDateLimits } from "../model/cycleLog.js";

class CycleOperations extends RecordOperations {
  insertBoundary(transaction, boundary) {
    return Boolean(transaction.insert(cycle_boundaries).values(boundary)
      .onConflictDoNothing({ target: [cycle_boundaries.kind, cycle_boundaries.date] })
      .returning({ id: cycle_boundaries.id }).get());
  }

  markDay = async (kind, date) => this.apply(contract.day(kind, date), async value =>
    await CycleBoundary.transaction(transaction => this.insertBoundary(transaction, value))
      || this.say("Такая отметка уже есть на эту дату"));

  saveCycleDate = async (boundary, date) =>
    this.apply(contract.day(boundary.kind, date), async value => {
      const saved = await CycleBoundary.transaction(transaction => {
        const limits = cycleDateLimits(CycleBoundary.readAll(transaction), boundary, todayYmd());

        if (!limits || (limits.min && date < limits.min) || date > limits.max) return false;
        if (!boundary.date) return this.insertBoundary(transaction, value);
        return Boolean(transaction.update(cycle_boundaries).set({ date })
          .where(eq(cycle_boundaries.id, boundary.id))
          .returning({ id: cycle_boundaries.id }).get());
      });

      return saved || this.say("Проверьте дату и соседние записи цикла");
    });
}

export const { markDay, saveCycleDate } = new CycleOperations(CycleBoundary);
