// Read both vault files for actions that need the latest shopping list and catalog.
import { Market } from "../market.js";
import { readItems } from "./items.js";
import { readList } from "./list.js";

export async function readMarket() {
  const [entries, records] = await Promise.all([readList(), readItems({ includeDeleted: true })]);

  return new Market(entries, records);
}
