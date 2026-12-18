// XP earned in each life area in the four weeks through the selected date.
import { t } from "#/shared/i18n/index.js";
import { useSettingsStore } from "#/shared/config/index.js";
import { addDays } from "#/shared/lib/dates.js";
import { chartColor, chartScale } from "#/shared/lib/chart.js";

const settingsStore = useSettingsStore();

export class LifeAreaReport {
  constructor(tasks, day) {
    const { areaMap, areas } = settingsStore;
    const since = addDays(day, -27);
    const scores = Object.fromEntries(areas.map(a => [a.name, 0]));
    // task XP per area, last 4 weeks up to the selected date
    const done = tasks
      .filter(t => t.isDone && t.doneOn && t.doneOn >= since && t.doneOn <= day);

    for (const t of done) {
      const area = areaMap[t.task.area];

      if (area) scores[area] += t.task.xp;
    }

    this.scores = scores;
  }

  get chart() {
    const scores = this.scores;
    const scale = chartScale();

    return {
      type: "radar",
      data: { labels: Object.keys(scores), datasets: [{
        label: t("widgets.xp.areasChart"), data: Object.values(scores), borderWidth: 2,
        backgroundColor: chartColor("--ui-accent", 0.3),
        borderColor: chartColor("--ui-accent"),
      }] },
      options: {
        plugins: { legend: { display: false } },
        scales: { r: { ...scale,
          angleLines: { color: scale.grid.color },
          pointLabels: { color: chartColor("--ui-chart-text") },
        } },
      },
    };
  }
}
