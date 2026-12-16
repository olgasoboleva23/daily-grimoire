import { Platform } from "obsidian";
import {
  computed, markRaw, nextTick, onBeforeUnmount, onDeactivated, reactive, shallowReactive, watch,
} from "vue";
import { AudioEngine } from "#/shared/lib/sounds.js";
import { SOUNDS } from "#/shared/config/index.js";
import { dayFanLayout } from "./dayFan.js";

const move = new AudioEngine(`${SOUNDS}/snd_scroll_menu.wav`);
const gem = new AudioEngine(`${SOUNDS}/snd_pickup_gem01.wav`);

export const dragState = () => reactive({ task: null, day: null, fan: null, active: false });

export function clearDrag(view) {
  Object.assign(view.drag, { task: null, day: null, fan: null, active: false });
}

function take(view, e) {
  e.preventDefault();
  e.stopPropagation();
  const task = view.drag.task;

  clearDrag(view);
  return task;
}

function previewTask(view, task, transfer) {
  if (!transfer) return;
  const calendar = view.calendarEl.value;
  const info = view.info(task), doc = calendar.ownerDocument;
  const preview = doc.createElement("div");
  preview.className = "ui-cal__drag-preview ui-row ui-gap-s";
  if (info.color) preview.style.setProperty("--area", info.color);
  if (info.sticker) {
    const sticker = doc.createElement("img");
    sticker.src = info.sticker;
    sticker.alt = "";
    sticker.className = "ui-cal__sticker";
    preview.append(sticker);
  }

  const label = doc.createElement("span");
  label.textContent = info.text;
  preview.append(label);
  calendar.append(preview);
  transfer.setData("text/plain", "");
  transfer.setDragImage(preview, -12, -12);
  window.setTimeout(() => preview.remove());
}

export function useDragSource(view, key, day = () => null) {
  const { drag } = view;

  return {
    start(e, showFan = false) {
      const task = !Platform.isMobile && e.target === e.currentTarget && view.task(key());

      if (!task) return e.preventDefault();
      const fan = showFan && view.ctx.view === "week"
        ? markRaw(dayFanLayout(view, e.clientX, e.clientY)) : null;

      Object.assign(drag, { task, day: day(), fan, active: false });
      previewTask(view, task, e.dataTransfer);
      window.setTimeout(() => { if (drag.task === task) drag.active = true; });
    },
    end: () => clearDrag(view),
  };
}

export function useDropZone(view, day) {
  const zone = reactive({ over: false });

  zone.enter = e => {
    if (!view.drag.task) return;
    e.preventDefault();
    zone.over = true;
  };

  zone.leave = () => { zone.over = false; };

  zone.drop = async e => {
    zone.over = false;
    if (!view.drag.task) return;
    const t = take(view, e), date = day();
    const done = !!date && date < view.ctx.today;

    if (await view.actions.place(t, date, done)) void (done ? gem : move).play({ gain: 0.25 });
  };

  return zone;
}

// Desktop uses the same drag for time slots and other dates. On touch screens
// pointer capture lets the row follow the finger inside the selected day.
export function useDaySort(view, props) {
  const zones = new Map(), rows = new Map();
  let grip, frame;
  const native = computed(() => {
    const { day, task } = view.drag;

    if (props.compact || day !== props.day) return null;
    return view.ctx.model.canReorder(day, task) ? task : null;
  });
  const sort = shallowReactive({
    touching: null, target: null, offset: "",
    get moving() { return this.touching ?? (view.drag.active ? native.value : null); },
    over(e, time) {
      if (!native.value) return;
      e.preventDefault();
      sort.target = nearest(native.value, time, e.clientY);
    },
    leave(e) {
      if (!e.currentTarget.contains(e.relatedTarget)) sort.target = null;
    },
    drop(e, time) {
      if (!native.value) return;
      const task = take(view, e);

      return place(task, nearest(task, time, e.clientY));
    },
    zone(time, el) { if (el) zones.set(time, el); else zones.delete(time); },
    row(entry, el) {
      if (entry.kind !== "open" || entry.follows) return;
      if (el) rows.set(entry.t.sourceKey, { task: entry.t, el });
      else rows.delete(entry.t.sourceKey);
    },
    start(e, task) {
      if (grip || !task || e.button !== 0 || !e.isPrimary) return;
      const row = e.currentTarget;
      row.setPointerCapture(e.pointerId);
      grip = { row, task, id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    move(e) {
      if (!grip || e.pointerId !== grip.id) return;
      if (!sort.moving) {
        if (Math.hypot(e.clientX - grip.x, e.clientY - grip.y) < 5) return;
        sort.touching = grip.task;
        nextTick(track);
      } else if (!frame) frame = grip.row.ownerDocument.defaultView.requestAnimationFrame(track);
      grip.x = e.clientX;
      grip.y = e.clientY;
    },
    end(e) {
      if (!grip || e.pointerId !== grip.id) return;
      const task = sort.moving;
      const target = task && destination(e.clientX, e.clientY);

      sort.cancel();
      return place(task, target);
    },
    cancel(e) {
      if (!grip || (e?.pointerId != null && e.pointerId !== grip.id)) return;
      const { row, id } = grip;
      grip = null;
      row.ownerDocument.defaultView.cancelAnimationFrame(frame);
      frame = null;
      if (row.hasPointerCapture(id)) row.releasePointerCapture(id);
      sort.touching = sort.target = null;
    },
  });

  function destination(x, y) {
    for (const [time, el] of zones) {
      const box = el.getBoundingClientRect();

      if (x < box.left || x > box.right || y < box.top - 2 || y > box.bottom + 2) continue;
      return nearest(sort.moving, time, y);
    }

    return null;
  }

  function nearest(source, time, y) {
    let to = null, after = false, distance = Infinity;

    for (const { task, el } of rows.values()) {
      if (task.id === source.id || task.dayGroup !== time) continue;
      const rect = el.getBoundingClientRect();
      const delta = y - (rect.top + rect.height / 2);

      if (Math.abs(delta) >= distance) continue;
      distance = Math.abs(delta);
      to = task;
      after = delta > 0;
    }

    return { time, to, after };
  }

  function place(task, target) {
    if (!target || (!target.to && target.time === task.dayGroup)) return;
    const { to, after, time } = target;

    if (!Platform.isMobile) void move.play({ gain: 0.25 });
    return view.actions.reorder(task, to, after, props.day, time);
  }

  function track() {
    if (!grip || !sort.moving) return;
    const { x, y, row } = grip;
    const win = row.ownerDocument.defaultView;
    const body = view.page;
    const rect = body.getBoundingClientRect();
    const top = Math.max(rect.top, 0), bottom = Math.min(rect.bottom, win.innerHeight);
    const scroll = body.scrollTop;

    if (y < top + 30) body.scrollTop -= 7;
    else if (y > bottom - 30) body.scrollTop += 7;
    sort.offset = `translate(${x + 8}px, ${y - 18}px)`;
    sort.target = destination(x, y);
    frame = body.scrollTop !== scroll ? win.requestAnimationFrame(track) : null;
  }

  watch(native, task => { if (!task) sort.target = null; });
  watch(() => view.ctx, () => sort.cancel());
  onBeforeUnmount(sort.cancel);
  onDeactivated(sort.cancel);
  return sort;
}
