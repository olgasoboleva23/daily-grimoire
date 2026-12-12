// Add a dated boundary once and keep an edited boundary between its original neighbours.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/cycle.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { cycleDateLimits } from "../model/cycleLog.js";
import { cycles } from "../model/repository/cycle.js";

class CycleOperations extends RecordOperations {
  markDay = (kind, date) => this.apply(contract.day(kind, date), async value =>
    await this.repository.mark(value) || this.say("Такая отметка уже есть на эту дату"));

  saveCycleDate = (boundary, date) => this.apply(contract.day(boundary.kind, date), async value => {
    const saved = await this.repository.saveDate(boundary, value, log => {
      const limits = cycleDateLimits(log, boundary, todayYmd());

      return limits && (!limits.min || date >= limits.min) && date <= limits.max;
    });

    return saved || this.say("Проверьте дату и соседние записи цикла");
  });
}

export const { markDay, saveCycleDate } = new CycleOperations(cycles);
