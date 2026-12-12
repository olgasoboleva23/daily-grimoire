import { t as tr } from "#/shared/i18n/index.js";

// Labels and groups of tasks in the calendar panel, using its configured areas.
export class CalendarAreaGrouping {
  constructor(settingsStore) { this.settingsStore = settingsStore; }

  title(g) {
    const { areaIcons, areaMap } = this.settingsStore;
    const name = areaMap[g] ?? g ?? tr("common.fields.other");

    return `${areaIcons[g] ?? "✦"} ${name[0].toUpperCase()}${name.slice(1)}`;
  }

  // `items` as group cards, one per run of the same area: { key, title, cards }
  group(items, card) {
    const runs = [];

    for (const t of items) {
      const a = t.area;

      if (!runs.length || runs.at(-1).a !== a) runs.push({ a, items: [] });
      runs.at(-1).items.push(t);
    }

    return runs.map((r, i) =>
      ({ key: `${i}|${r.a}`, title: this.title(r.a), cards: r.items.map(card) }));
  }
}
