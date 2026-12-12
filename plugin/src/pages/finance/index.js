// Finance page view, data loader and changes that refresh it.
import { LEDGER } from "#/shared/config/index.js";
import { useRulesStore } from "#/entities/ledger/index.js";
import { loadFinance } from "./lib/finance.js";
import View from "./ui/index.vue";

const rulesStore = useRulesStore();

export default {
  view: View, load: loadFinance, watches: [`${LEDGER}/`], stores: [() => rulesStore.budgets],
};
