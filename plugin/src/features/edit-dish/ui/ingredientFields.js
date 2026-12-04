import { amountFields, amountUnits, inputQuantity, quantityKind } from "#/entities/dish/index.js";

export function editIngredient(line) {
  return { ...line, ...amountFields(line.amount) };
}

export const completeAmount = line => !line.range || quantityKind(line.quantity) === "range";

export function saveIngredient({ quantity = "", unit = "", range = false, ...line }) {
  const original = amountFields(line.amount);

  if (line.amount !== undefined && quantity === original.quantity && unit === original.unit
    && range === original.range) return line;
  const number = inputQuantity(quantity);

  if (number && (number.to != null) === range) {
    line.amount = unit ? { ...number, unit } : number;
  } else {
    const label = amountUnits[unit]?.[0] ?? unit;

    line.amount = quantity ? { text: [quantity, label].filter(Boolean).join(" ") } : null;
  }

  return line;
}
