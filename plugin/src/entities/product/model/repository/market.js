// Read the shopping list and catalog from the same saved database version.
import { Collection } from "#/shared/db/collection.js";
import { Market } from "../market.js";
import { readProductRecords } from "./items.js";
import { readShoppingRecords } from "./list.js";

export const readMarket = () => Collection.read(rows =>
  new Market(readShoppingRecords(rows), readProductRecords(rows)));
