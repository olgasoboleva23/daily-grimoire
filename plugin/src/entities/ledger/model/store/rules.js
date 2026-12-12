import { Store } from "#/shared/lib/store.js";
import { FinanceRule } from "../financeRule.js";

class FinanceRuleStore extends Store {
  constructor() { super({ state: { budgets: {} } }); }

  watch() {
    FinanceRule.watch(values => { this.state.budgets = values?.budgets ?? {}; });
  }
}

const rules = new FinanceRuleStore();
rules.watch();

export const useRulesStore = () => rules.state;
