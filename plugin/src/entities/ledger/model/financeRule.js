import { Preference } from "#/shared/db/preference.js";
import { finance_rules } from "#/shared/db/tables.js";

export class FinanceRule extends Preference {
  static table = finance_rules;
  static scope = "finance-rules";
}
