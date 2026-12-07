// Add a dated boundary once, even when the card is pressed twice.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { nextId } from "#/shared/lib/ids.js";
import * as contract from "../contract/cycle.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { cycleDateLimits } from "../model/cycleLog.js";
import { cycles } from "../model/repository/cycle.js";

class CycleOperations extends RecordOperations {
  markDay = (kind, date) => this.apply(contract.day(kind, date), boundary =>
    this.repository.edit(records => {
      const log = this.repository.logFrom(records);

      return this.#appendIfMissing(records, log, boundary);
    }));

  saveCycleDate = (boundary, date) => this.apply(contract.day(boundary.kind, date), async value => {
    const saved = await this.repository.edit(records => {
      const log = this.repository.logFrom(records);
      const limits = cycleDateLimits(log, boundary, todayYmd());

      if (!limits || (limits.min && date < limits.min) || date > limits.max) return null;

      if (!boundary.date) return this.#appendIfMissing(records, log, value);
      const [id, current] = Object.entries(records).find(([, row]) =>
        row.kind === boundary.kind && row.date === boundary.date);

      return { ...records, [id]: { ...current, date } };
    });

    return saved || this.say("Проверьте дату и соседние записи цикла");
  });

  #appendIfMissing(records, log, boundary) {
    const exists = log.some(entry => entry.kind === boundary.kind && entry.date === boundary.date);

    if (exists) return null;

    const id = nextId("c", Object.keys(records));

    return { ...records, [id]: boundary };
  }
}

export const { markDay, saveCycleDate } = new CycleOperations(cycles);
