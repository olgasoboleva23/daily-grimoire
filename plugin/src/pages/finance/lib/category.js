// Format a spending category and size its bar against the budget or the largest category.
import { money } from "#/shared/lib/format.js";

export function category(name, value, max, color, budget) {
  const over = !!budget && value > budget;

  return {
    name, over,
    amount: budget
      ? `${money(value)} / ${money(budget)} · ${Math.round(value / budget * 100)}%`
      : money(value),
    width: Math.max((budget ? Math.min(value / budget, 1) : value / (max || 1)) * 100, 1.5),
    fill: over ? "var(--ui-pink-deep)" : `var(${color})`,
  };
}
