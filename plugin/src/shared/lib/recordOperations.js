import { t } from "#/shared/i18n/index.js";
// Check input and editor snapshots against current records before a model write.
import isEqual from "lodash/isEqual.js";
import { fail } from "./check.js";
import { say } from "#/shared/ui/notice.js";

const wholeRecord = record => record;

/** @template Model */
export class RecordOperations {
  say = say;
  missingRecordMessage = t("app.status.gone");
  changedRecordMessage = t("app.status.changed");

  /** @param {Model} model */
  constructor(model, editorFields = wholeRecord) {
    this.model = model;
    this.editorFields = editorFields;
  }

  static matches(current, before, fields = wholeRecord) {
    return isEqual(fields(current), fields(before));
  }

  /**
   * @template T, R
   * @template [Rejected=never]
   * @param {import("./check.js").CheckResult<T>} result
   * @param {(value: T) => R} write
   * @param {Rejected | false} [rejected]
   */
  apply(result, write, rejected = false) {
    if (result.valid) return write(result.value);
    this.say(result.problem);
    return rejected;
  }

  checkRecord(record, check, options = {}) {
    if (!record) return fail(this.missingRecordMessage);
    if ("before" in options) {
      const { before } = options;

      if (!before || !RecordOperations.matches(record, before, this.editorFields))
        return fail(this.changedRecordMessage);
    }

    return check(record);
  }
}
