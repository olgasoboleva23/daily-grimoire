// Validate catalog edits, allocate product IDs and update open shopping entries.
import { Notice } from "obsidian";
import { serial } from "#/shared/vault/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { RecordOperations } from "#/shared/lib/recordOperations.js";
import * as contract from "../contract/product.js";
import { catalog, readMarketItem } from "../model/repository/items.js";
import { list } from "../model/repository/list.js";

const changed = "The item changed meanwhile, nothing written";

export const adding = serial();

class ProductOperations extends RecordOperations {
  addProduct = async ({ name, marks = [] }) => {
    const result = contract.product({ name, type: "food", marks });

    return this.apply(result, value => adding(() => catalog.add(contract.catalogRecord(value))),
      null);
  };

  editProduct = async (id, values, before) => {
    let problem;
    const saved = await catalog.update(id, current => {
      if (current.deleted || !RecordOperations.matches(current, before)) return null;
      const result = contract.product(values);

      if (result.valid) return contract.catalogRecord(result.value, current);
      problem = result.problem;
      return null;
    });

    if (problem) return this.say(problem);
    if (!saved) new Notice("Item changed. Open it again to edit.");
    return saved;
  };

  resolveProduct = async (name, type, id) => {
    if (!id) return this.apply(contract.product({ name, type }),
      value => catalog.add(contract.catalogRecord(value), true));

    if (!await readMarketItem(id)) throw new Error(`Market record ${id} is missing`);
    return id;
  };

  buyItem = async ({ listId, id }) =>
    await this.repository.buy(listId, id, todayYmd) || this.say(changed);

  removeItem = async ({ listId, id }) =>
    await this.repository.remove(listId, id) || this.say(changed);

  writeShoppingList = async input => this.apply(contract.requests(input),
    requests => this.repository.addRequests(requests), { added: 0, joined: 0 });
}

export const {
  addProduct, editProduct, buyItem, removeItem, resolveProduct, writeShoppingList,
} = new ProductOperations(list);
