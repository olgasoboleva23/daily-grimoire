// Add a dated boundary once, even when the card is pressed twice.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import { nextId } from "#/shared/lib/ids.js";
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/cycle.js";
import { CycleLog } from "../model/cycleLog.js";
import { cycles } from "../model/repository/cycle.js";

class CycleOperations extends RecordOperations {
  markDay = (kind, date) => this.addDay(kind, date);

  endYesterday = day => this.addDay("end", day,
    records => CycleLog.fromRecords(records).endFor(day));

  addDay = (kind, date, selectDate = () => date) => {
    const result = contract.day(kind, date);

    if (!result.valid) return say(result.problem);
    return this.repository.edit(all => {
      const records = Object.values(all), selected = selectDate(records);

      if (records.some(record => record.kind === kind && record.date === selected)) return null;
      return { ...all, [nextId("c", Object.keys(all))]: { kind, date: selected } };
    });
  };
}

export const { markDay, endYesterday } = new CycleOperations(cycles);
