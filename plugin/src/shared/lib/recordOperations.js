// Check input and editor snapshots against current records before a collection write.
import { fail, ok } from "./check.js";
import { say } from "#/shared/ui/notice.js";

const wholeRecord = record => record;

/** @template {Pick<import("../db/records.js").Records, "get" | "add" | "update" | "remove">} Repository */
export class RecordOperations {
  say = say;
  missingRecordMessage = "that record is gone";
  changedRecordMessage = "that record changed";

  /** @param {Repository} repository */
  constructor(repository, editorFields = wholeRecord) {
    this.repository = repository;
    this.editorFields = editorFields;
  }

  static matches(current, before, fields = wholeRecord) {
    const expected = typeof before === "string" ? before : JSON.stringify(fields(before));

    return JSON.stringify(fields(current)) === expected;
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

  add(result, prefix, rejected = false) {
    return this.apply(result, value => this.repository.add(value, prefix), rejected);
  }

  checkRecord(record, check, options) {
    if (!record) return fail(this.missingRecordMessage);
    if ("before" in options) {
      const { before } = options;

      if (!before || !RecordOperations.matches(record, before, this.editorFields))
        return fail(this.changedRecordMessage);
    }

    return check(record);
  }

  change = async (id, check, edit, options = {}) => {
    let prepared;

    if (options.prepare) {
      const record = await this.repository.get(id);
      const result = this.checkRecord(record, check, options);

      if (!result.valid) return this.say(result.problem);
      prepared = await options.prepare(result.value);
      if (prepared === false) return false;
    }

    let problem = this.missingRecordMessage;
    const saved = await this.repository.update(id, record => {
      const result = this.checkRecord(record, check, options);

      if (result.valid) return edit(record, result.value, prepared);
      problem = result.problem;
      return null;
    });

    return saved || this.say(problem);
  };

  remove = async (id, check = ok, options = {}) => {
    let problem;
    const saved = await this.repository.remove(id, record => {
      const result = this.checkRecord(record, check, options);

      if (!result.valid) problem = result.problem;
      return result.valid;
    });

    return saved || this.say(problem ?? this.missingRecordMessage);
  };
}
