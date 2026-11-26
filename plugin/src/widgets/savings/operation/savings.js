// Append a deposit to the latest text of the selected savings note.
import { todayYmd } from "#/shared/lib/dates.js";
import { edit } from "#/shared/vault/index.js";

export async function deposit(path, sum) {
  if (Number.isFinite(sum) && sum > 0)
    await edit(path, text => `${text.trimEnd()}\n- ${todayYmd()} ${sum}\n`);
}
