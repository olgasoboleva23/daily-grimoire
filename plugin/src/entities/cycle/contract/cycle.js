// Validate a boundary before storing it.
import { t } from "#/shared/i18n/index.js";
import { entry } from "./cycle.yaml";
import { check } from "#/shared/lib/check.js";

export class CycleContract {
  static day(kind, date) {
    return check(entry, { kind, date }, t("widgets.cycle.chooseBoundary"));
  }
}
