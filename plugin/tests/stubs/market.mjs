// Deliver the same two JSON snapshots as the vault event listener.
import { marketStore } from "#/entities/product/index.js";
import { MARKET_LIST, MARKET_RECORDS } from "#/shared/config/index.js";

export function loadMarketFiles(files) {
  marketStore.putCatalog(JSON.parse(files[MARKET_RECORDS] ?? "{}"));
  marketStore.putList(files[MARKET_LIST] ? JSON.parse(files[MARKET_LIST]) : null);
}
