import { amountFields, amountUnits, inputQuantity } from "#/entities/dish/index.js";

export function editIngredient(line) {
  return { ...line, ...amountFields(line.amount) };
}

export function saveIngredient({ quantity = "", unit = "", ...line }) {
  const original = amountFields(line.amount);

  if (line.amount !== undefined && quantity === original.quantity && unit === original.unit) return line;
  const number = inputQuantity(quantity);

  if (number) {
    line.amount = unit ? { ...number, unit } : number;
  } else {
    const label = amountUnits[unit]?.[0] ?? unit;

    line.amount = quantity ? { text: [quantity, label].filter(Boolean).join(" ") } : null;
  }

  return line;
}
