// The current shopping list, catalog and purchase history.
import { computed, ref } from "vue";
import { Product } from "../product.js";
import { catalog, readItems } from "../repository/items.js";
import { list, readList } from "../repository/list.js";
import { Market } from "../market.js";

const version = ref(0);
let missing = true;

export const marketStore = {
  version,
  market: computed(() => {
    void version.value;
    return new Market(list.records, Object.fromEntries(catalog.records), missing);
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

export async function readMarket() {
  const [entries, records] = await Promise.all([readList(), readItems({ includeDeleted: true })]);

  return new Market(Object.entries(entries), records);
}

export async function foodProducts(options) {
  const records = await readItems(options);

  return Object.entries(records).map(([id, raw]) => new Product(raw, id)).filter(p => p.isFood)
    .map(p => ({ id: p.id, name: p.name, marks: p.marks, ...(p.deleted && { deleted: true }) }));
}
