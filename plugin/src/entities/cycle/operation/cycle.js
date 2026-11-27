// Add a dated boundary once, even when the card is pressed twice.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { nextId } from "#/shared/lib/ids.js";
import * as contract from "../contract/cycle.js";
import { CycleLog } from "../model/cycleLog.js";
import { cycles } from "../model/repository/cycle.js";

class CycleOperations extends RecordOperations {
  markDay = (kind, date) => this.apply(contract.day(kind, date), boundary =>
    this.repository.edit(records => {
      const log = this.repository.logFrom(records);

      return this.#appendIfMissing(records, log, boundary);
    }));

  endYesterday = day => this.apply(contract.day("end", day), () =>
    this.repository.edit(records => {
      const log = this.repository.logFrom(records);
      const date = new CycleLog(log).endFor(day);

      return this.#appendIfMissing(records, log, { kind: "end", date });
    }));

  #appendIfMissing(records, log, boundary) {
    const exists = log.some(entry => entry.kind === boundary.kind && entry.date === boundary.date);

    if (exists) return null;

    const id = nextId("c", Object.keys(records));

    return { ...records, [id]: boundary };
  }
}

export const { markDay, endYesterday } = new CycleOperations(cycles);
