// Validate journal changes and food settings before saving.
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/food.js";
import { food } from "../model/repository/food.js";
import { appendMeal, deleteMeal, saveFoodNote } from "../model/repository/log.js";

class FoodOperations extends RecordOperations {
  logEaten = (date, item) => this.apply(contract.eaten({ ...item, date }), appendMeal);

  removeEaten = (date, index) => this.apply(contract.removal({ date, index }), deleteMeal);

  setFoodNote = (date, text) => this.apply(contract.note({ date, text }), saveFoodNote);

  saveMarks = marks =>
    this.apply(contract.marks(marks), values => this.repository.setMarks(values));

  setTrainingTask = id => this.apply(contract.trainingTask(id),
    task => this.repository.setTrainingTask(task));
}

export const { logEaten, removeEaten, setFoodNote, saveMarks, setTrainingTask } =
  new FoodOperations(food);
