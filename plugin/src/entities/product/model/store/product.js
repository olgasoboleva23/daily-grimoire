// Publish catalog and shopping-list changes after their database writes are saved.
import { ref } from "vue";
import { Collection } from "#/shared/db/collection.js";
import { Store } from "#/shared/lib/store.js";
import { readProductRecords } from "../repository/items.js";
import { readShoppingRecords } from "../repository/list.js";

export const productCatalogRevision = ref(0);

class ProductCatalogStore extends Store {
  constructor() {
    super({ state: { products: null } });
    Collection.watch({
      scope: "products",
      onChange: reader => {
        this.state.products = readProductRecords(reader);
        productCatalogRevision.value++;
      },
    });
  }
}

class ShoppingListStore extends Store {
  constructor() {
    super({ state: { entries: null } });
    Collection.watch({
      scope: "shopping",
      onChange: reader => { this.state.entries = readShoppingRecords(reader); },
    });
  }
}

const productCatalogStore = new ProductCatalogStore();

const shoppingListStore = new ShoppingListStore();

export const useProductCatalogStore = () => productCatalogStore.state;

export const useShoppingListStore = () => shoppingListStore.state;
