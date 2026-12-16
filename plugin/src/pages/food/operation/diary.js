// Read meals and lagged wellbeing entries on the same connection for the requested dates.
import { FoodDay, readFoodRange } from "#/entities/food-log/index.js";
import { readJournalRange } from "#/entities/weight/index.js";
import { FoodJournal } from "../model/foodJournal.js";

export class DiaryOperations {
  static exportRows(range, data) {
    return FoodDay.read(() => {
      const log = readFoodRange(range);
      const journals = readJournalRange({ ...range, food: true });

      return new FoodJournal({ ...data, log, journals }).exportRows(range);
    });
  }
}
