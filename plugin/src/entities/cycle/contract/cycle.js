// The YAML checks serve both a button press and the records received from the vault.
import { entry, records } from "./cycle.yaml";
import { check, parse } from "#/shared/lib/check.js";

export const day = (kind, date) => check(entry, { kind, date }, "choose a cycle boundary and date");

export const validateRecords = json => parse(records, json, "cycle.json");
