// Load the dashboard card for the selected day from the current cycle log.
import { useCycleStore } from "#/entities/cycle/index.js";
import { todayYmd } from "#/shared/lib/dates.js";
import { CycleSummary } from "../model/cycleSummary.js";

export async function loadCycle({ day = todayYmd() }) {
  const cycleStore = useCycleStore();
  const summary = new CycleSummary(cycleStore.log ?? [], day, cycleStore.period);
  const { mark, head, history, rows, charts } = summary;

  return { day, info: !!head, mark, history, head, rows, charts };
}
