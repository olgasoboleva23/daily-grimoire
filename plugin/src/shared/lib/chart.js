// Chart.js passes its own canvas for dataset, axis and grid colors.
export const chartColor = (token, alpha = 1) => ({ chart }) => {
  const hex = getComputedStyle(chart.canvas).getPropertyValue(token).trim();
  const m = hex.match(/^#?([0-9a-f]{6})$/i);

  if (!m) return `rgba(150, 150, 150, ${alpha})`;
  const n = parseInt(m[1], 16);

  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

// Chart.js doesn't inherit CSS colours, including the labels and grid around its data.
export const chartScale = () => ({
  ticks: { color: chartColor("--ui-chart-text"),
    backdropColor: chartColor("--ui-surface", 0.75) },
  grid: { color: chartColor("--ui-chart-grid", 0.1) },
});
