// The shop's purchases in file order.
import { PURCHASES_JSON } from "#/shared/config/index.js";
import { collection } from "#/shared/vault/index.js";

export const purchases = collection(PURCHASES_JSON);
