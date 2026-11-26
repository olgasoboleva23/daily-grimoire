// The weight records in file order.
import { WEIGHT_JSON } from "#/shared/config/index.js";
import { collection } from "#/shared/vault/index.js";

export const weights = collection(WEIGHT_JSON);
