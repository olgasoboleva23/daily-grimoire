// Validate a boundary before storing it.
import { t } from "#/shared/i18n/index.js";
import { entry } from "./cycle.yaml";
import { check } from "#/shared/lib/check.js";

export const day = (kind, date) => check(entry, { kind, date }, t("widgets.cycle.chooseBoundary"));
