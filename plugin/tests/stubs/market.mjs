import { Market, useProductCatalogStore, useShoppingListStore } from "#/entities/product/index.js";

const shoppingListStore = useShoppingListStore();
const productCatalogStore = useProductCatalogStore();

export function currentMarket() {
  return new Market(shoppingListStore.entries, productCatalogStore.products);
}
