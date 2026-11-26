// Task XP, level progress, heatmap legends and health on the Dashboard.
// Level from total XP: level n costs base + (n-1)*step XP (config.levelCost); progress is what's
// left over.
export const levelInfo = (total, base, step) => {
  let left = total;

  for (let level = 1; ; level++) {
    const cost = base + (level - 1) * step;

    if (left < cost) return { level, progress: left, cost };
    left -= cost;
  }
};

// XP Today's legend (config.levels): each level's colour and its top XP, the last one "<the one
// before>+"
export const xpLegend = levels => levels.map(({ name, cls, max }, i) =>
  ({ name, cls, max: max === Infinity ? `${levels[i - 1].max}+` : max }));

const HP_MAX = 50;

export function vitals({ missed, doneToday }) {
  const damage = missed.reduce((sum, task) => sum + 2 * task.hpStars, 0);
  const heal = doneToday.reduce((sum, task) => sum + task.hpStars, 0);

  return { hp: Math.max(0, Math.min(HP_MAX, HP_MAX - damage + heal)), hpMax: HP_MAX, damage, heal };
}
