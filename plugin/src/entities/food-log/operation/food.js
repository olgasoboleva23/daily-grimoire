// Save journal days and food settings using the latest contents of their files.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/food.js";
import { FoodDay } from "../model/foodDay.js";
import { FoodSettings } from "../model/foodSettings.js";
import { food } from "../model/repository/food.js";
import { log } from "../model/repository/log.js";

class FoodOperations extends RecordOperations {
  editDay(result, edit) {
    return this.apply(result, value => this.repository.edit(days => {
      const { date } = value;
      const day = new FoodDay(days[date], date);
      const changed = edit(day, value);

      if (!changed) return null;
      if (changed.eaten.length || changed.note) return { ...days, [date]: changed };
      const rest = { ...days };

      delete rest[date];
      return rest;
    }));
  }

  logEaten = (date, id) => this.editDay(contract.eaten({ date, id }),
    (day, value) => ({ eaten: [...day.eaten, value.id], note: day.note }));

  removeEaten = (date, index) => this.editDay(contract.removal({ date, index }), day => {
    if (index >= day.eaten.length) return null;
    return { eaten: day.eaten.filter((_, i) => i !== index), note: day.note };
  });

  setFoodNote = (date, text) => this.editDay(contract.note({ date, text }),
    (day, value) => ({ eaten: day.eaten, note: value.text }));

  saveMarks = marks => this.apply(contract.marks(marks), values =>
    food.edit(data => {
      const previous = new FoodSettings(data).marks;
      const tags = [...previous, ...values].map(m => Number(m.tag?.slice(1)) || 0);
      let n = Math.max(0, ...tags);
      const saved = values.map(m => ({
        tag: m.tag ?? `m${++n}`, icon: m.icon, name: m.name,
      }));

      return { ...data, marks: saved };
    }));

  setTrainingTask = id => this.apply(contract.trainingTask(id),
    task => food.edit(data => ({ ...data, task })));
}

export const { logEaten, removeEaten, setFoodNote, saveMarks, setTrainingTask } =
  new FoodOperations(log);
