// Required fields for creating a Markdown note from a supported template.
import { t } from "#/shared/i18n/index.js";
import * as schema from "./doc.yaml";
import { check, fail, ok } from "#/shared/lib/check.js";
import { daily, KINDS } from "../lib/kind.js";

export class DocContract {
  static #templates = [daily, ...Object.values(KINDS)];

  static create(kind, values, folder) {
    if (!this.#templates.includes(kind)) return fail(t("widgets.collection.chooseTemplate"));
    const fields = kind === daily ? schema.daily : schema.doc;
    const result = check(fields, { folder, values });

    if (!result.valid) return result;
    if (kind.statuses && !kind.statuses.some(option => option.value === values.status))
      return fail(t("widgets.collection.chooseStatus"));
    if (kind.types && !kind.types.some(option => option.value === values.media_type))
      return fail(t("widgets.collection.chooseMediaType"));
    const copy = result.value.values;

    delete copy.__proto__;
    delete copy.prototype;
    delete copy.constructor;
    return ok({ kind, ...result.value });
  }
}
