import { Store } from "#/shared/lib/store.js";
import { Collection } from "#/shared/db/collection.js";
import { readRules } from "../repository/rules.js";

class RulesStore extends Store {
  constructor() {
    super({ state: { budgets: {} } });
    Collection.watch({
      scope: "finance-rules",
      onChange: reader => { this.state.budgets = readRules(reader).budgets ?? {}; },
      onClose: () => { this.state.budgets = {}; },
    });
  }
}

export const { state: rulesStore } = new RulesStore();
