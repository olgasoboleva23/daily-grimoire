import { Records } from "#/shared/db/records.js";
import { rewards as table } from "#/shared/db/tables.js";

export const rewards = new Records(table, "rewards");
