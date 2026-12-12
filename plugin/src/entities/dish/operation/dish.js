// Create, edit or archive a dish after checking its current record and recipe fields.
import { fail, ok } from "#/shared/lib/check.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/dish.js";
import { Dish, changedIngredient, missingDishProduct } from "../model/dish.js";

const changed = "dish could not be saved. Open it again to edit.";

class DishOperations extends RecordOperations {
  missingRecordMessage = changed;
  changedRecordMessage = changed;

  async save(write, rejected) {
    try { return await write(); }
    catch (error) {
      if (![missingDishProduct, changedIngredient].includes(error?.message)) throw error;
      this.say(error.message);
      return rejected;
    }
  }

  addDish = values => this.save(() => this.add(contract.dish(values), null), null);

  editDish = (id, values, { before, offeredTypes } = {}) => {
    const check = current => {
      if (current.deleted) return fail(changed);
      const keepType = !values.type && current.type && offeredTypes
        && !offeredTypes.includes(current.type);

      return contract.dish(keepType ? { ...values, type: current.type } : values);
    };

    return this.save(() => this.change(id, check, (current, value) => ({ ...current, ...value }),
      before ? { before } : {}), false);
  };

  removeDish = id => this.save(() =>
    this.change(id, current => current.deleted ? fail(changed) : ok(current),
      current => ({ ...current, deleted: true })), false);
}

export const { addDish, editDish, removeDish } = new DishOperations(Dish);
