// Create, edit or archive a dish after checking its current record and recipe fields.
import { fail, ok } from "#/shared/lib/check.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/dish.js";
import { dishes } from "../model/repository/dishes.js";

const changed = "dish could not be saved. Open it again to edit.";

class DishOperations extends RecordOperations {
  missingRecordMessage = changed;
  changedRecordMessage = changed;

  addDish = async values => this.add(contract.dish(values), "d", null);

  editDish = (id, values, { before, offeredTypes } = {}) => {
    const check = current => {
      if (current.deleted) return fail(changed);
      const keepType = !values.type && current.type && offeredTypes
        && !offeredTypes.includes(current.type);

      return contract.dish(keepType ? { ...values, type: current.type } : values);
    };

    return this.change(id, check, (current, value) => ({ ...current, ...value }),
      before ? { before } : {});
  };

  removeDish = id => this.change(id, current => current.deleted ? fail(changed) : ok(current),
    current => ({ ...current, deleted: true }));
}

export const { addDish, editDish, removeDish } = new DishOperations(dishes);
