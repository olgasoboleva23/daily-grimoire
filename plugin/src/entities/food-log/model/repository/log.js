// Food journal days in log.json.
import { FOOD_LOG } from "#/shared/config/index.js";
import { Collection, readJson } from "#/shared/vault/index.js";

export const log = new Collection(FOOD_LOG);

export const readLog = () => readJson(FOOD_LOG, {});
