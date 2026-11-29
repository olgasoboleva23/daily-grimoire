// Week fan geometry: scheduling sectors around the task and a completion band at the rim.
function point(radius, degrees) {
  const radians = degrees * Math.PI / 180;

  return [radius * Math.cos(radians), radius * Math.sin(radians)];
}

const inner = 55, schedule = 138, outer = 174;

export const fanSize = 360;

const sector = (inner, outer) => [
  `M ${point(inner, -15)} L ${point(outer, -15)}`,
  `A ${outer} ${outer} 0 0 1 ${point(outer, 15)} L ${point(inner, 15)}`,
  `A ${inner} ${inner} 0 0 0 ${point(inner, -15)} Z`,
].join(" ");

export const sectorPath = sector(inner, schedule);

export const donePath = sector(schedule, outer);

export function dayFanLayout(source, clientX, clientY) {
  const calendar = source.closest(".ui-cal").getBoundingClientRect();
  const pane = source.closest(".ui-view__page")?.getBoundingClientRect() ?? calendar;
  const win = source.ownerDocument.defaultView;
  const left = Math.max(0, pane.left), right = Math.min(win.innerWidth, pane.right);
  const top = Math.max(0, pane.top), bottom = Math.min(win.innerHeight, pane.bottom);
  const scale = Math.max(0, Math.min(1, (right - left) / fanSize, (bottom - top) / fanSize));
  const room = fanSize / 2 * scale;
  const x = clientX ?? calendar.left, y = clientY ?? calendar.top;
  const horizontal = x - left < room ? 1 : right - x < room ? -1 : 0;
  const vertical = y - top < room ? 1 : bottom - y < room ? -1 : 0;
  const verticalFacing = vertical > 0 ? 90 : -90;
  const facing = horizontal ? Math.atan2(vertical, horizontal) * 180 / Math.PI : verticalFacing;
  const angles = Array.from({ length: 7 }, (_, i) => facing + (facing > 0 ? 3 - i : i - 3) * 30);

  // Include the ends of the fan and each cardinal extremum so split panes and corners fit.
  const rim = Array.from({ length: 15 }, (_, i) => point(outer, facing - 105 + 15 * i));
  const clamp = (v, low, high, axis) => {
    const offsets = rim.map(p => p[axis]);

    return Math.max(low - scale * (Math.min(-inner, ...offsets) - 2),
      Math.min(v, high - scale * (Math.max(inner, ...offsets) + 2)));
  };

  return {
    x: clamp(x, left, right, 0) - calendar.left,
    y: clamp(y, top, bottom, 1) - calendar.top,
    size: fanSize * scale, angles,
  };
}

// Leave the centre available for reordering neighbouring tasks, but never reschedule there.
export function inFanCenter(event, fan) {
  if (!fan) return false;
  const rect = event.currentTarget.closest(".ui-cal").getBoundingClientRect();
  const x = event.clientX - rect.left - fan.x, y = event.clientY - rect.top - fan.y;

  return Math.hypot(x, y) < inner * fan.size / fanSize;
}
