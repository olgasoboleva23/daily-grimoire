// Put a low supply back on the shopping list and confirm the addition.
import { say } from "#/shared/ui/notice.js";
import { addToMarket } from "./addItem.js";

export async function runsLow(name, type, id = null) {
  await addToMarket(name, type, id);
  say(`${name} → Celestial Market`);
}
