// Catalog products, shopping-list operations and purchase history.
export {
  useProductCatalogStore, useShoppingListStore,
} from "./model/store/product.js";

export { Market } from "./model/market.js";

export { MarketItem } from "./model/marketItem.js";

export { catOf, groupByCategory, marketCats } from "./lib/product.js";

export { Product } from "./model/product.js";

export {
  adding, addProduct, editProduct, ProductOperations, resolveProduct,
} from "./operation/product.js";

export { buyItem, removeItem, writeShoppingList } from "./operation/marketItem.js";

export { default as MarketItemWindow } from "./ui/MarketItemWindow/index.vue";

export { openEditItem, openNewProduct } from "./ui/MarketItemWindow/open.js";

export { pickOrAddProduct } from "./ui/pickProduct.js";
