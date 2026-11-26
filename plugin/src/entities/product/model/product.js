// Create or edit a catalog product, buy an open item or remove its shopping-list row.
import { Notice } from "obsidian";
import { productRecord } from "../contract/product.js";
import { adding, addCatalogItem, catalog } from "./repository/items.js";

export async function addProduct({ name, marks = [] }) {
  if (!name?.trim()) return null;
  return adding(() => addCatalogItem(productRecord({ name, type: "food", marks })));
}

export async function editProduct(id, values, before) {
  if (!values.name?.trim()) return false;
  const saved = await catalog.update(id, current => {
    if (current.deleted || JSON.stringify(current) !== JSON.stringify(before)) return null;
    return productRecord(values, current);
  });

  if (!saved) new Notice("Item changed. Open it again to edit.");
  return saved;
}
