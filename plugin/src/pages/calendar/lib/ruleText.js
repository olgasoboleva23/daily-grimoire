// A 🔁 rule in short words: "every 3 days when done" → "every 3 days after done", weekdays → "Mon ·
// Wed · Fri" (+ " after done" for "when done"); an unknown rule comes back as written.
export const ruleText = rule => {
  const r = rule.trim(), base = r.replace(/\s*when done$/, ""), after = base !== r;
  const weekly = base.match(/^every week on (.+)$/);
  const interval = base.match(/^every (\d+) (day|week|month|year)s?$/);
  const unit = base.match(/^every (day|week|month|year)$/);
  const monthly = base.match(/^every month on the (\w+)$/);
  let text = base;

  if (weekly) text = weekly[1].split(/,\s*|\s+and\s+/).map(d => d.slice(0, 3)).join(" · ");
  else if (interval) text = `every ${interval[1]} ${interval[2]}s`;
  else if (unit) text = unit[1] === "day" ? "daily" : `${unit[1]}ly`;
  else if (monthly) text = `monthly, the ${monthly[1]}`;

  return after ? `${text} after done` : text;
};
