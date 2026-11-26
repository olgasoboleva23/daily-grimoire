// Data for the weight card. Weight: a line chart of the last 30
// days, the last value, the change vs a week ago; the free journals (a note each in JOURNALS: its
// name the file's, its `reasons` and `lag` its properties): a level 0–3 and today's reasons, bars
// for 30 days (the reasons in the tooltip) over the cycle's period days.
import { addDays, dm, todayYmd } from "#/shared/lib/dates.js";
import { WeightLog, readWeight, readJournals } from "#/entities/weight/index.js";
import { readCycle } from "#/entities/cycle/index.js";
import { chartColor, chartScale } from "#/shared/lib/chart.js";

const DAYS = 30;

// the weight's line over the 30 days, scaled to the values there are (null: none, no chart)
function weightChart(days, vals) {
  const seen = vals.filter(v => v !== null);

  return seen.length ? {
    type: "line",
    data: { labels: days.map(dm), datasets: [{
      label: "⚖️ Weight", data: vals, spanGaps: true, tension: 0.3,
      borderColor: chartColor("--ui-pink-deep"),
      backgroundColor: chartColor("--ui-pink-deep", 0.3),
    }] },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: chartScale(),
        y: { ...chartScale(),
          suggestedMin: Math.min(...seen) - 0.5, suggestedMax: Math.max(...seen) + 0.5,
        },
      },
    },
  } : null;
}

// the log's levels as bars over the cycle's period days (shaded), the reasons in the tooltip
function logChart(days, entries, period) {
  return {
    type: "bar",
    data: { labels: days.map(dm), datasets: [
      {
        label: "level", data: entries.map(e => e?.level ?? null),
        backgroundColor: chartColor("--ui-pink-deep"), borderRadius: 4, order: 1,
      },
      {
        label: "period",
        data: period.map(p => p ? 3 : null),
        backgroundColor: chartColor("--ui-purple", 0.18),
        barPercentage: 1, categoryPercentage: 1, grouped: false, order: 2,
      },
    ] },
    options: {
      plugins: { legend: { display: false }, tooltip: {
        filter: i => i.datasetIndex === 0,
        callbacks: { label: i => {
          const e = entries[i.dataIndex];

          return e ? `${e.level}${e.reasons.length ? " · " + e.reasons.join(", ") : ""}` : "";
        } },
      } },
      scales: { x: chartScale(), y: { ...chartScale(), min: 0, max: 3,
        ticks: { ...chartScale().ticks, stepSize: 1 },
      } },
    },
  };
}

// { weight: { missing } | { last, change, chart },
//   logs: [{ path, name, reasons, lag, now, chart }] };
// every mode at once, the card switches between them without loading
export async function loadWeight({ dv, app }) {
  const today = todayYmd();
  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i - DAYS + 1));
  const weightText = await readWeight(app);
  let weight = { missing: true };

  if (weightText !== null) {
    const ws = new WeightLog(weightText).entries, last = ws.at(-1) ?? null;
    const ref = last && [...ws].reverse().find(w => w.date <= addDays(last.date, -7));
    const delta = ref ? +(last.kg - ref.kg).toFixed(1) : null;
    const byDay = new Map(ws.map(w => [w.date, w.kg]));
    weight = {
      missing: false, last, history: ws.map(w => ({ date: w.date, value: `${w.kg} kg` })),
      change: delta === null ? null : `${delta > 0 ? "+" : ""}${delta}`,   // vs a week ago
      chart: weightChart(days, days.map(d => byDay.get(d) ?? null)),
    };
  }

  const cycle = readCycle(dv), period = days.map(d => !!cycle?.on(d)?.isPeriod);
  const logs = (await readJournals()).map(({ entries, ...j }) => ({
    ...j, day: today, now: entries.get(today) ?? null,   // today's entry
    chart: logChart(days, days.map(d => entries.get(d) ?? null), period),
  }));

  return { weight, logs };
}
