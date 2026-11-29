// The calendar's drag and drop. A row (a day's task, a Missed row, a panel card: useDragSource) is
// dragged onto a day's zone, a sector of the day fan or the panel (useDropZone; no day = no date),
// or, in its own day, onto another open task of its group, before or after it by the half it's
// over (useReorder). The tab's state (dragState, view.drag): the task and the day it's dragged
// from, so that day shows as the source (no 📅 zone there, ✓ a strip at the bottom); `active`
// once the tab shows its zones (a tick later: zones covering the row at dragstart cancel the
// drag).
import { Platform } from "obsidian";
import { computed, markRaw, reactive } from "vue";
import { dayFanLayout, inFanCenter } from "./dayFan.js";
import { AudioEngine } from "#/shared/lib/sounds.js";
import { SOUNDS } from "#/shared/config/index.js";

const move = new AudioEngine(`${SOUNDS}/snd_scroll_menu.wav`);
const gem = new AudioEngine(`${SOUNDS}/snd_pickup_gem01.wav`);

export const dragState = () => reactive({ task: null, day: null, active: false, fan: null });

// what a drop takes: the dragged task, once
function take(view, e) {
  e.preventDefault();
  e.stopPropagation();
  const t = view.drag.task;

  Object.assign(view.drag, { task: null, day: null, fan: null, active: false });
  return t;
}

// a row's dragstart / dragend; key: the task's, day: the one the row is in (a card: none)
export function useDragSource(view, key, day = () => null) {
  const { drag } = view;

  return {
    start(e) {
      if (Platform.isMobile || view.ctx.view !== "week") return e.preventDefault();
      const task = view.task(key());

      if (!task) return e.preventDefault();
      const source = e.currentTarget;
      const fan = markRaw(dayFanLayout(source, e.clientX, e.clientY));
      Object.assign(drag, { task, day: day(), fan, active: false });
      if (e.dataTransfer) {
        e.dataTransfer.setData("text/plain", "");
        const info = view.info(task);
        const preview = source.ownerDocument.createElement("div");
        preview.className = "ui-cal__drag-preview ui-row ui-gap-s";
        if (info.color) preview.style.setProperty("--area", info.color);
        const sticker = source.querySelector(".ui-cal__sticker");

        if (sticker) preview.append(sticker.cloneNode());
        const label = source.ownerDocument.createElement("span");
        label.textContent = info.text;
        preview.append(label);
        source.closest(".ui-cal").append(preview);
        e.dataTransfer.setDragImage(preview, -12, -12);
        window.setTimeout(() => preview.remove());
      }

      source.classList.add("ui-cal__drag-source");
      window.setTimeout(() => { if (drag.fan === fan && drag.task) drag.active = true; });
    },
    end(e) {
      e.currentTarget.classList.remove("ui-cal__drag-source");
      Object.assign(drag, { task: null, day: null, fan: null, active: false });
    },
  };
}

// a drop target: `over` while the dragged task is above it; a drop places the task on `day`
// (none: no date), done or open
export function useDropZone(view, day = () => null, done = false) {
  const zone = reactive({ over: false });

  const accepts = e => view.drag.task && !inFanCenter(e, view.drag.fan);

  zone.enter = e => {
    zone.over = !!accepts(e);
    if (!zone.over) return;
    e.preventDefault();
  };

  zone.leave = () => { zone.over = false; };

  zone.drop = async e => {
    zone.over = false;
    if (!accepts(e)) return;
    const t = take(view, e);

    if (!t) return;
    void (done ? gem : move).play({ gain: 0.25 });
    await view.actions.place(t, day(), done);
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
    const target = view.task(key());

    return !!target && drag.task.canReorder(target);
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
