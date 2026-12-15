// Task XP, level progress, heatmap legends and health on the Dashboard.
// Level n costs base + (n-1)*step XP. Progress is the XP left over.
export const levelInfo = (total, base, step) => {
  let left = total;

  for (let level = 1; ; level++) {
    const cost = base + (level - 1) * step;

    if (left < cost) return { level, progress: left, cost };
    left -= cost;
  }
};

// Each level shows its colour and upper XP limit. The last label uses the previous limit plus "+".
export const xpLegend = levels => levels.map(({ name, cls, max }, i) =>
  ({ name, cls, max: max === Infinity ? `${levels[i - 1].max}+` : max }));

const HP_MAX = 50;

export function vitals({ missed, doneToday }) {
  const damage = missed.reduce((sum, item) => sum + 2 * item.task.hpStars, 0);
  const heal = doneToday.reduce((sum, item) => sum + item.task.hpStars, 0);

  return { hp: Math.max(0, Math.min(HP_MAX, HP_MAX - damage + heal)), hpMax: HP_MAX, damage, heal };
}
