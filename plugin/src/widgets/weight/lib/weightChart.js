// Chart.js configurations for weight measurements and journal levels.
import { t } from "#/shared/i18n/index.js";
import { dm } from "#/shared/lib/dates.js";
import { chartColor, chartScale } from "#/shared/lib/chart.js";

// the weight's line over the 30 days, scaled to the values there are (null: none, no chart)
export function weightChart(days, vals) {
  const seen = vals.filter(v => v !== null);

  return seen.length ? {
    type: "line",
    data: { labels: days.map(dm), datasets: [{
      label: t("widgets.weight.chartTitle"), data: vals, spanGaps: true, tension: 0.3,
      borderColor: chartColor("--ui-accent"),
      backgroundColor: chartColor("--ui-accent", 0.3),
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
export function logChart(days, entries, period) {
  return {
    type: "bar",
    data: { labels: days.map(dm), datasets: [
      {
        label: t("widgets.journal.levelChart"), data: entries.map(e => e?.level ?? null),
        backgroundColor: chartColor("--ui-accent"), borderRadius: 4, order: 1,
      },
      {
        label: t("widgets.cycle.chartPeriod"),
        data: period.map(p => p ? 3 : null),
        backgroundColor: chartColor("--ui-primary", 0.18),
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
