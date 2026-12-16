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

// an open task of a day as a reorder target (key: its own, day: its day, none: never): `mark`
// (before | after) while the dragged task of its group is over it, by the half it's over
export function useReorder(view, key, day) {
  const { drag } = view;
  const row = reactive({ mark: null });
  const onto = computed(() => {
    if (!drag.task || !day() || drag.day !== day()) return false;
    return view.actions.reorderTargets(day(), drag.task).some(t => t.sourceKey === key());
  });
  const half = e => {
    const r = e.currentTarget.getBoundingClientRect();

    return e.clientY > r.top + r.height / 2 ? "after" : "before";
  };

  row.over = e => {
    if (!onto.value) return;
    e.preventDefault();
    row.mark = half(e);
  };

  row.leave = () => { row.mark = null; };

  row.drop = e => {
    if (!onto.value) return;
    row.mark = null;
    const t = take(view, e), after = half(e) === "after";

    void move.play({ gain: 0.25 });
    return view.actions.reorder(t, view.task(key()), after, day());
  };

  return row;
}

// The handle sorts one day's roots. Native row dragging between dates stays separate.
export function useDaySort(view, props) {
  const zones = new Map(), rows = new Map();
  let grip, frame;
  const sort = shallowReactive({
    moving: null, target: null, offset: "",
    zone(time, el) { if (el) zones.set(time, el); else zones.delete(time); },
    row(entry, el) {
      if (entry.kind !== "open" || entry.follows) return;
      if (el) rows.set(entry.t.sourceKey, { task: entry.t, el });
      else rows.delete(entry.t.sourceKey);
    },
    start(e, task) {
      if (grip || !task || e.button !== 0 || !e.isPrimary) return;
      const button = e.currentTarget;
      button.setPointerCapture(e.pointerId);
      grip = { button, task, id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    move(e) {
      if (!grip || e.pointerId !== grip.id) return;
      if (!sort.moving) {
        if (Math.hypot(e.clientX - grip.x, e.clientY - grip.y) < 5) return;
        sort.moving = grip.task;
        nextTick(track);
      } else if (!frame) frame = grip.button.ownerDocument.defaultView.requestAnimationFrame(track);
      grip.x = e.clientX;
      grip.y = e.clientY;
    },
    end(e) {
      if (!grip || e.pointerId !== grip.id) return;
      const task = sort.moving;
      const target = task && destination(e.clientX, e.clientY);

      sort.cancel();
      if (!target || (!target.to && target.time === task.dayGroup)) return;
      const { to, after, time } = target;

      return view.actions.reorder(task, to, after, props.day, time);
    },
    cancel(e) {
      if (!grip || (e?.pointerId != null && e.pointerId !== grip.id)) return;
      const { button, id } = grip;
      grip = null;
      button.ownerDocument.defaultView.cancelAnimationFrame(frame);
      frame = null;
      if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
      sort.moving = sort.target = null;
    },
  });

  function destination(x, y) {
    for (const [time, el] of zones) {
      const box = el.getBoundingClientRect();

      if (x < box.left || x > box.right || y < box.top - 2 || y > box.bottom + 2) continue;
      let to = null, after = false, distance = Infinity;

      for (const { task, el: row } of rows.values()) {
        if (task === sort.moving || task.dayGroup !== time) continue;
        const rect = row.getBoundingClientRect();
        const delta = y - (rect.top + rect.height / 2);

        if (Math.abs(delta) >= distance) continue;
        distance = Math.abs(delta);
        to = task;
        after = delta > 0;
      }

      return { time, to, after };
    }

    return null;
  }

  function track() {
    if (!grip || !sort.moving) return;
    const { x, y, button } = grip;
    const win = button.ownerDocument.defaultView;
    const body = Platform.isMobile ? view.page : props.scrollBody;
    const rect = body.getBoundingClientRect();
    const top = Math.max(rect.top, 0), bottom = Math.min(rect.bottom, win.innerHeight);
    const scroll = body.scrollTop;

    if (y < top + 30) body.scrollTop -= 7;
    else if (y > bottom - 30) body.scrollTop += 7;
    sort.offset = `translate(${x + 8}px, ${y - 18}px)`;
    sort.target = destination(x, y);
    frame = body.scrollTop !== scroll ? win.requestAnimationFrame(track) : null;
  }

  watch(() => view.ctx, () => sort.cancel());
  onBeforeUnmount(sort.cancel);
  onDeactivated(sort.cancel);
  return sort;
}
