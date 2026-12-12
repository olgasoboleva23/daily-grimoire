import { Store } from "#/shared/lib/store.js";
import { FinanceRule } from "../financeRule.js";

const rules = new Store({ state: { budgets: {} } });
FinanceRule.watch(values => { rules.state.budgets = values?.budgets ?? {}; });

export const rulesStore = rules.state;
