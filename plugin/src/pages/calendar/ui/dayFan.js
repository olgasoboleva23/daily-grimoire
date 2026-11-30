// Week fan geometry: scheduling sectors and a completion band at the rim, just beside the
// pointer for a day's task (its day's rows stay free), around it for a task without a day.
function point(radius, degrees) {
  const radians = degrees * Math.PI / 180;

  return [radius * Math.cos(radians), radius * Math.sin(radians)];
}

const inner = 55, schedule = 138, outer = 174;
const aside = 70;

export const fanSize = 360;

const sector = (inner, outer) => [
  `M ${point(inner, -15)} L ${point(outer, -15)}`,
  `A ${outer} ${outer} 0 0 1 ${point(outer, 15)} L ${point(inner, 15)}`,
  `A ${inner} ${inner} 0 0 0 ${point(inner, -15)} Z`,
].join(" ");

export const sectorPath = sector(inner, schedule);

export const donePath = sector(schedule, outer);

function besidePointer(x, left, right, scale) {
  const toRight = right - x >= (outer + aside) * scale || right - x >= x - left;

  return toRight ? { x: x + aside * scale, facing: 0 } : { x: x - aside * scale, facing: 180 };
}

export function dayFanLayout(source, clientX, clientY) {
  const calendar = source.closest(".ui-cal").getBoundingClientRect();
  const pane = source.closest(".ui-view__page")?.getBoundingClientRect() ?? calendar;
  const win = source.ownerDocument.defaultView;
  const left = Math.max(0, pane.left), right = Math.min(win.innerWidth, pane.right);
  const top = Math.max(0, pane.top), bottom = Math.min(win.innerHeight, pane.bottom);
  const scale = Math.max(0, Math.min(1, (right - left) / fanSize, (bottom - top) / fanSize));
  const room = fanSize / 2 * scale;
  const inDay = !!source.closest(".ui-cal__day");
  let x = clientX ?? calendar.left, facing;
  const y = clientY ?? calendar.top;

  if (inDay) ({ x, facing } = besidePointer(x, left, right, scale));
  else {
    const horizontal = x - left < room ? 1 : right - x < room ? -1 : 0;
    const vertical = y - top < room ? 1 : bottom - y < room ? -1 : 0;

    facing = horizontal ? Math.atan2(vertical, horizontal) * 180 / Math.PI
      : vertical > 0 ? 90 : -90;
  }

  const angles = Array.from({ length: 7 }, (_, i) => facing + (facing > 0 ? 3 - i : i - 3) * 30);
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
