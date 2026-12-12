import { Preference } from "#/shared/db/preference.js";

export class FinanceRule extends Preference {
  static kind = "finance_rules";
  static scope = "finance-rules";
}
