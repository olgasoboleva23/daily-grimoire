// Validate journal changes and food settings before saving.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/food.js";
import { FoodSettings } from "../model/foodSettings.js";
import { food } from "../model/repository/food.js";
import { appendMeal, deleteMeal, saveFoodNote } from "../model/repository/log.js";

class FoodOperations extends RecordOperations {
  logEaten = (date, id) => this.apply(contract.eaten({ date, id }), appendMeal);

  removeEaten = (date, index) => this.apply(contract.removal({ date, index }), deleteMeal);

  setFoodNote = (date, text) => this.apply(contract.note({ date, text }), saveFoodNote);

  saveMarks = marks => this.apply(contract.marks(marks), values =>
    this.repository.edit(data => {
      const previous = new FoodSettings(data).marks;
      const tags = [...previous, ...values].map(m => Number(m.tag?.slice(1)) || 0);
      let n = Math.max(0, ...tags);
      const saved = values.map(m => ({
        tag: m.tag ?? `m${++n}`, icon: m.icon, name: m.name,
      }));

      return { ...data, marks: saved };
    }));

  setTrainingTask = id => this.apply(contract.trainingTask(id),
    task => this.repository.edit(data => ({ ...data, task })));
}

export const { logEaten, removeEaten, setFoodNote, saveMarks, setTrainingTask } =
  new FoodOperations(food);
