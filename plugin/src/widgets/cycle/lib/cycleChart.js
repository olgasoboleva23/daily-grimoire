// a day of a cycle: period, ovulation, fertile (the 5 days before the ovulation) or none
import { t } from "#/shared/i18n/index.js";

export const pill = (c, n) => n <= (c.period ?? 0) ? "period"
  : n === c.ovulation ? "ovulation"
  : c.ovulation && n >= c.ovulation - 5 && n < c.ovulation ? "fertile"
  : "plain";

// columns of `values` against their largest, a line at their average (labelled "avg N d")
export function chart(values) {
  const max = Math.max(...values);
  const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);

  return {
    avg: t("widgets.cycle.average", { avg }),
    line: avg / max * 100,
    cols: values.map(v => ({ v, height: v / max * 100 })),
  };
}
