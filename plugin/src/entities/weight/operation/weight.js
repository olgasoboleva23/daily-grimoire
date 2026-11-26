// Save today's weight measurement in the weight log.
import { say } from "#/shared/ui/notice.js";
import { todayYmd } from "#/shared/lib/dates.js";
import * as contract from "../contract/weight.js";
import { editWeight } from "../model/repository/weight.js";
import { dayLine } from "./dayLine.js";

export async function logWeight(typed) {
  const { valid, problem, value: kg } = contract.weight(typed);

  if (!valid) return say(problem);

  await editWeight(text => {
    const date = todayYmd();

    return dayLine(text, contract.WEIGHT_LINE, date, `- ${date} ${kg}`);
  });
  return true;
}
