// Chart.js passes its own canvas for dataset, axis and grid colors.
const chartValue = (chart, token) => getComputedStyle(chart.canvas).getPropertyValue(token).trim();

export const chartColor = (token, alpha = 1) => ({ chart }) => {
  const hex = chartValue(chart, token);
  const m = hex.match(/^#?([0-9a-f]{6})$/i);

  if (!m) return `rgba(150, 150, 150, ${alpha})`;
  const n = parseInt(m[1], 16);

  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

// Chart.js doesn't inherit CSS colours, including the labels and grid around its data.
export const chartScale = () => ({
  ticks: { color: chartColor("--ui-chart-text"),
    backdropColor: chartColor("--ui-surface", 0.75) },
  grid: {
    color: ({ chart }) => chartValue(chart, "--ui-chart-grid"),
    borderColor: ({ chart }) => chartValue(chart, "--ui-chart-axis"),
  },
});
