// Add a dated boundary once and keep an edited boundary between its original neighbours.
import { t } from "#/shared/i18n/index.js";
import { eq } from "drizzle-orm";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { cycle_boundaries } from "#/shared/db/tables.js";
import { CycleContract } from "../contract/cycle.js";
import { CycleBoundary } from "../model/cycleBoundary.js";
import { cycleDateLimits } from "../model/cycleLog.js";

class CycleOperations extends RecordOperations {
  insertBoundary(boundary) {
    return Boolean(CycleBoundary.insert().values(boundary)
      .onConflictDoNothing({ target: [cycle_boundaries.kind, cycle_boundaries.date] })
      .returning({ id: cycle_boundaries.id }).get());
  }

  markDay = async (kind, date) => this.apply(CycleContract.day(kind, date), async value =>
    await this.model.transaction(() => this.insertBoundary(value))
      || this.say(t("widgets.cycle.duplicate")));

  saveCycleDate = async (boundary, date) =>
    this.apply(CycleContract.day(boundary.kind, date), async value => {
      const saved = await this.model.transaction(() => {
        const limits = cycleDateLimits(this.model.all(), boundary, todayYmd());

        if (!limits || (limits.min && date < limits.min) || date > limits.max) return false;
        if (!boundary.date) return this.insertBoundary(value);
        return Boolean(CycleBoundary.updateTable().set({ date })
          .where(eq(cycle_boundaries.id, boundary.id))
          .returning({ id: cycle_boundaries.id }).get());
      });

      return saved || this.say(t("widgets.cycle.checkDates"));
    });
}

export const { markDay, saveCycleDate } = new CycleOperations(CycleBoundary);
