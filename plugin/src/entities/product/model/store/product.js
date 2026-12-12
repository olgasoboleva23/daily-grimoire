import { Store } from "#/shared/lib/store.js";
import { ProductOperations } from "../../operation/product.js";
import { MarketItemOperations } from "../../operation/marketItem.js";
import { Product } from "../product.js";
import { MarketItem } from "../marketItem.js";

class ProductCatalogStore extends Store {
  constructor() {
    super({
      state: { products: {} },
      getters: {
        activeProducts: ({ products }) => Object.fromEntries(Object.entries(products)
          .filter(([, product]) => !product.deleted)),
        allFoods: ({ products }) => Object.entries(products)
          .filter(([, product]) => product.type === "food")
          .map(([id, { name, type, marks = [], deleted }]) =>
            ({ id: Number(id), name, type, marks, ...(deleted && { deleted: true }) })),
        foods: ({ allFoods }) => allFoods.filter(food => !food.deleted),
      },
    });
  }

  watch() {
    Product.watch(products => { this.state.products = products; },
      () => { this.state.products = {}; }, orm => ProductOperations.readAll(orm));
  }
}

class ShoppingListStore extends Store {
  constructor() {
    super({ state: { entries: null } });
  }

  watch() {
    MarketItem.watch(entries => { this.state.entries = entries; },
      () => { this.state.entries = null; }, orm => MarketItemOperations.readAll(orm));
  }
}

const catalog = new ProductCatalogStore();
catalog.watch();
const shopping = new ShoppingListStore();
shopping.watch();

export const useProductCatalogStore = () => catalog.state;

export const useShoppingListStore = () => shopping.state;
