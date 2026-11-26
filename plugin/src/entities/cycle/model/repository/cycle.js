// The cycle records in file order.
import { CYCLE_JSON } from "#/shared/config/index.js";
import { collection } from "#/shared/vault/index.js";

export const cycles = collection(CYCLE_JSON);
