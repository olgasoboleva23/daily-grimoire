// Format of body journal entries and the journal files editable from the card.
import * as v from "valibot";
import { check } from "#/shared/lib/check.js";
import { JOURNALS } from "#/shared/config/index.js";

export const ENTRY = /^- (\d{4}-\d{2}-\d{2}) ([0-3])(?: (.+))?$/;

const journalPath = v.pipe(v.string(), v.check(path =>
  path.startsWith(JOURNALS + "/") && /^[^/]+\.md$/.test(path.slice(JOURNALS.length + 1)),
"choose a journal from the weight card"));
const levelProblem = "choose a level from 0 to 3";
const entrySchema = v.object({
  level: v.pipe(v.number(), v.integer(levelProblem), v.minValue(0, levelProblem),
    v.maxValue(3, levelProblem)),
  reasons: v.array(v.string()),
  path: journalPath,
});

export const journal = path => check(journalPath, path);

export const entry = (path, level, reasons) => check(entrySchema, { path, level, reasons });
