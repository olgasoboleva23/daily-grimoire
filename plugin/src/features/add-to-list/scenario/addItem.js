// Put an existing or newly named catalog item on the shopping list.
import { adding, resolveProduct, writeShoppingList } from "#/entities/product/index.js";

export const addToMarket = (name, type, id = null) => adding(async () => {
  const item = await resolveProduct(name, type, id);

  if (!item) return false;
  return (await writeShoppingList([{ item }])).added > 0;
});
