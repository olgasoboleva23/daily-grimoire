// The catalog and shopping list each follow their own vault file.
import { Store } from "#/shared/lib/store.js";
import { vaultSync } from "#/shared/vault/index.js";
import { catalog } from "../repository/items.js";
import { list } from "../repository/list.js";

class ProductCatalogStore extends Store {
  constructor(repository) {
    super({ state: { products: null } });
    vaultSync.watchFile({
      path: repository.path,
      onChange: json => { this.state.products = repository.recordsFrom(json); },
    });
  }
}

class ShoppingListStore extends Store {
  constructor(repository) {
    super({ state: { entries: null } });
    vaultSync.watchFile({
      path: repository.path,
      onChange: json => { this.state.entries = repository.recordsFrom(json); },
    });
  }
}

const productCatalogStore = new ProductCatalogStore(catalog);
const shoppingListStore = new ShoppingListStore(list);

export const useProductCatalogStore = () => productCatalogStore.state;

export const useShoppingListStore = () => shoppingListStore.state;
