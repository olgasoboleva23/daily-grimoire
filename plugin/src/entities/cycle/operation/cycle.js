// Add a dated boundary once and keep an edited boundary between its original neighbours.
import { eq } from "drizzle-orm";
import { say } from "#/shared/ui/notice.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { cycle_boundaries } from "#/shared/db/tables.js";
import * as contract from "../contract/cycle.js";
import { CycleBoundary } from "../model/cycleBoundary.js";
import { cycleDateLimits } from "../model/cycleLog.js";

function insertBoundary(transaction, boundary) {
  return Boolean(transaction.insert(cycle_boundaries).values(boundary)
    .onConflictDoNothing({ target: [cycle_boundaries.kind, cycle_boundaries.date] })
    .returning({ id: cycle_boundaries.id }).get());
}

export async function markDay(kind, date) {
  const result = contract.day(kind, date);

  if (!result.valid) return say(result.problem);
  const added = await CycleBoundary.transaction(transaction =>
    insertBoundary(transaction, result.value));

  return added || say("Такая отметка уже есть на эту дату");
}

export async function saveCycleDate(boundary, date) {
  const result = contract.day(boundary.kind, date);

  if (!result.valid) return say(result.problem);
  const saved = await CycleBoundary.transaction(transaction => {
    const limits = cycleDateLimits(CycleBoundary.readAll(transaction), boundary, todayYmd());

    if (!limits || (limits.min && date < limits.min) || date > limits.max) return false;
    if (!boundary.date) return insertBoundary(transaction, result.value);
    transaction.update(cycle_boundaries).set({ date })
      .where(eq(cycle_boundaries.id, boundary.id)).run();
    return true;
  });

  return saved || say("Проверьте дату и соседние записи цикла");
}
