// The editable fields of an item in the market catalog. Only food products carry marks.
import * as schema from "./product.yaml";
import { check, ok } from "#/shared/lib/check.js";

export class ProductContract {
  static create(formValues) {
    const result = check(schema.product, formValues);

    if (result.valid && result.value.type !== "food") delete result.value.marks;
    return result;
  }

  static update(formValues, originalProduct) {
    const result = this.create(formValues);

    if (!result.valid) return result;
    const { marks: _marks, ...fields } = originalProduct;

    return ok({ ...fields, ...result.value });
  }

  static #needText = text =>
    text.replace(/\[/g, "(").replace(/\]/g, ")").replace(/[\r\n]+/g, " ");

  static requests(input) {
    const result = check(schema.requests, input);

    if (!result.valid) return result;
    for (const row of result.value) {
      row.dish = this.#needText(row.dish);
      row.amount = this.#needText(row.amount);
    }

    return result;
  }
}
