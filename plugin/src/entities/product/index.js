// Catalog products, shopping-list operations and purchase history.
export { foodProducts, marketStore, readMarket } from "./model/store/product.js";

export { MarketItem } from "./model/marketItem.js";

export { catOf, groupByCategory, marketCats } from "./lib/product.js";

export { readItems, readMarketItem } from "./model/repository/items.js";

export {
  adding, addProduct, editProduct, writeShoppingList, buyItem, removeItem, resolveProduct,
} from "./operation/product.js";

export { default as MarketItemWindow } from "./ui/MarketItemWindow/index.vue";

export { openEditItem, openNewProduct } from "./ui/MarketItemWindow/open.js";

export { pickOrAddProduct } from "./ui/pickProduct.js";
