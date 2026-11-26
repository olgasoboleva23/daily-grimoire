// The shop's rewards in file order.
import { REWARDS } from "#/shared/config/index.js";
import { collection } from "#/shared/vault/index.js";

export const rewards = collection(REWARDS);
