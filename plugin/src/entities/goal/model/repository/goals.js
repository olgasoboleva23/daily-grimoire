// Goals keyed by the ID kept in each linked task.
import { GOALS_JSON } from "#/shared/config/index.js";
import { Collection } from "#/shared/vault/index.js";

export const goals = new Collection(GOALS_JSON);
