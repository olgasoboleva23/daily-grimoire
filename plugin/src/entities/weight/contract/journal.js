// Format of body journal entries and the journal files editable from the card.
import { check } from "#/shared/lib/check.js";
import * as schema from "./journal.yaml";

export const ENTRY = /^- (\d{4}-\d{2}-\d{2}) ([0-3])(?: (.+))?$/;

export const journal = path => check(schema.journal, path);

export const entry = (path, level, reasons, date) =>
  check(schema.entry, { path, level, reasons, date });
