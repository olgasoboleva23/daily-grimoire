// The current shopping list, catalog and purchase history.
import { computed, ref } from "vue";
import { catalog } from "./repository/items.js";
import { list } from "./repository/list.js";
import { marketOf } from "./market.js";

const version = ref(0);
let missing = true;

export const marketStore = {
  version,
  market: computed(() => {
    void version.value;
    return { ...marketOf(list.records, Object.fromEntries(catalog.records)), missing };
  }),
  putList(json) {
    list.load(json ?? {});
    missing = json === null;
    version.value++;
  },
  putCatalog(json) {
    catalog.load(json);
    version.value++;
  },
};
