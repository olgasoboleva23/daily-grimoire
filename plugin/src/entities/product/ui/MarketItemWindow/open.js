// Open a new or existing product, loading its food marks through the caller when needed.
import { t as tr } from "#/shared/i18n/index.js";
import { Notice } from "obsidian";
import { openWindow } from "#/shared/ui/Window/index.ts";
import { ProductOperations } from "../../operation/product.js";
import MarketItemWindow from "./index.vue";

// the new product's id, null closed
export const openNewProduct = async (name, readMarks) =>
  openWindow(MarketItemWindow, { name, marks: await readMarks() });

// true once saved, null closed; a gone item: the notice, no window
export async function openEditItem(id, readMarks) {
  const before = await ProductOperations.find(id);

  if (!before) return void new Notice(tr("planning.market.itemGone"));
  const marks = before.type === "food" ? await readMarks() : [];

  return openWindow(MarketItemWindow, { id, before, marks });
}
