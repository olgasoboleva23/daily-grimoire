import { check, parse } from "#/shared/lib/check.js";
import * as schema from "./journal.yaml";

export const validateRecords = json => parse(schema.records, json);

export function journal({ name, reasons, lag }) {
  const result = check(schema.journal, { name, reasons, lag, entries: {} });

  if (!result.valid) return result;
  const value = result.value;
  return { ...result, value: {
    ...value, name: value.name.trim(), reasons: value.reasons.map(reason => reason.trim()).filter(Boolean),
  } };
}

export const entry = (level, reasons, date) => check(schema.entry, { level, reasons, date });
