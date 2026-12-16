import { check, parse } from "#/shared/lib/check.js";
import * as schema from "./journal.yaml";

export class JournalContract {
  static validateRecords = json => parse(schema.records, json);

  static create({ name, reasons, lag }) {
    const result = check(schema.create, { name, reasons, lag, entries: {} });

    if (result.valid) result.value.reasons = result.value.reasons.filter(Boolean);
    return result;
  }

  static entry = (level, reasons, date) => check(schema.entry, { level, reasons, date });
}
