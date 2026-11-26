// Record a cycle boundary on the selected date.
import { say } from "#/shared/ui/notice.js";
import * as contract from "../contract/cycle.js";
import { appendCycleLine } from "../model/repository/cycle.js";

export function markDay(kind, date) {
  const { valid, problem } = contract.boundary(kind, date);

  if (!valid) return say(problem);
  return appendCycleLine(`- ${kind}:: ${date}`);
}
