// Total XP through the selected date and health and mana for today.
import { t } from "#/shared/i18n/index.js";
import { useSettingsStore } from "#/shared/config/index.js";
import { CycleLog, Mana } from "#/entities/cycle/index.js";
import { levelInfo, vitals } from "../lib/xp.js";

const settingsStore = useSettingsStore();

export class LevelToday {
  constructor(all, day, today, log, period) {
    const total = all.filter(t => t.isDone && t.doneOn && t.doneOn <= day)
      .reduce((sum, t) => sum + t.task.xp, 0);
    const v = vitals({
      missed: all.filter(t => t.isOverdue(today)),
      doneToday: all.filter(t => t.doneOn === today),
    });
    const { base, step } = settingsStore.levelCost;
    const mp = Mana.fromCycle(new CycleLog(log ?? []).on(today, period));
    const { level, progress, cost } = levelInfo(total, base, step);
    const vital = (name, value, max, title) =>
      ({ name, mod: name.toLowerCase(), value, max, width: value / max * 100, title });

    Object.assign(this, { total, level, progress, cost, fill: (progress / cost * 100).toFixed(1) });
    this.vitals = [
      vital("HP", v.hp, v.hpMax, t("widgets.xp.healthChange", { damage: v.damage, heal: v.heal })),
      mp && vital("MP", mp.value, mp.max,
        t("widgets.xp.manaHint", { line: mp.line, day: mp.day, table: mp.table })),
    ].filter(Boolean);
  }
}
