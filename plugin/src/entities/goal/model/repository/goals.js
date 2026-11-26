// Goals keyed by the ID kept in each linked task.
import { GOALS_JSON } from "#/shared/config/index.js";
import { collection } from "#/shared/vault/index.js";

export const goals = collection(GOALS_JSON);
