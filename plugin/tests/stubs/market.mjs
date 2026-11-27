import { Market, useProductCatalogStore, useShoppingListStore } from "#/entities/product/index.js";
import { MARKET_LIST, MARKET_RECORDS } from "#/shared/config/index.js";

const shoppingListStore = useShoppingListStore();
const productCatalogStore = useProductCatalogStore();

export function loadMarketFiles(files) {
  productCatalogStore.products = JSON.parse(files[MARKET_RECORDS] ?? "null");
  shoppingListStore.entries = JSON.parse(files[MARKET_LIST] ?? "null");
}

export function currentMarket() {
  return new Market(shoppingListStore.entries, productCatalogStore.products);
}
