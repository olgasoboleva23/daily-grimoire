// A reward bought from the shop page plays its sound and reports the result.
import { t } from "#/shared/i18n/index.js";
import { say } from "#/shared/ui/notice.js";
import { Notice } from "obsidian";
import { ASSETS } from "#/shared/config/index.js";
import { AudioEngine } from "#/shared/lib/sounds.js";
import { logPurchase } from "../scenario/logPurchase.js";

const star = new AudioEngine(`${ASSETS}/star.wav`);

export async function buy(name, cost) {
  void star.play();
  const bought = await logPurchase(name, cost);

  if (bought) new Notice(t("widgets.shop.bought", { name, cost }));
  else say(t("widgets.shop.notEnough", { name }));
  return bought;
}
