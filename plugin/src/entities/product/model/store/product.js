import { Store } from "#/shared/lib/store.js";
import { Product } from "../product.js";
import { MarketItem } from "../marketItem.js";

const catalog = new Store({ state: { products: {} } });
Product.watch(products => { catalog.state.products = products; },
  () => { catalog.state.products = {}; });

const shopping = new Store({ state: { entries: null } });
MarketItem.watch(entries => { shopping.state.entries = entries; },
  () => { shopping.state.entries = null; });

export const useProductCatalogStore = () => catalog.state;

export const useShoppingListStore = () => shopping.state;
