import { Platform } from "obsidian";
import { computed, markRaw, reactive } from "vue";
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
