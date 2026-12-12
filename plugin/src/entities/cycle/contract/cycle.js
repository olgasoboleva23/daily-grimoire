// Validate a boundary before storing it.
import { entry } from "./cycle.yaml";
import { check } from "#/shared/lib/check.js";

export const day = (kind, date) => check(entry, { kind, date }, "choose a cycle boundary and date");
