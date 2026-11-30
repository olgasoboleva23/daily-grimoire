import { computed, reactive } from "vue";
import { AudioEngine } from "#/shared/lib/sounds.js";
import { SOUNDS } from "#/shared/config/index.js";

const move = new AudioEngine(`${SOUNDS}/snd_scroll_menu.wav`);

export const dragState = () => reactive({ task: null, day: null });

export function clearDrag(view) {
  Object.assign(view.drag, { task: null, day: null });
}

function take(view, e) {
  e.preventDefault();
  e.stopPropagation();
  const task = view.drag.task;

  clearDrag(view);
  return task;
}

function previewTask(view, task, row, transfer) {
  if (!transfer) return;
  const info = view.info(task), doc = row.ownerDocument;
  const preview = doc.createElement("div");
  preview.className = "ui-cal__drag-preview ui-row ui-gap-s";
  if (info.color) preview.style.setProperty("--area", info.color);
  const sticker = row.querySelector(".ui-cal__sticker");

  if (sticker) preview.append(sticker.cloneNode());
  const label = doc.createElement("span");
  label.textContent = info.text;
  preview.append(label);
  row.closest(".ui-cal").append(preview);
  transfer.setData("text/plain", "");
  transfer.setDragImage(preview, -12, -12);
  window.setTimeout(() => preview.remove());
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
  row.start = e => {
    if (!day() || e.target !== e.currentTarget) return e.preventDefault();
    const task = view.task(key());

    if (!task) return e.preventDefault();
    Object.assign(drag, { task, day: day() });
    previewTask(view, task, e.currentTarget, e.dataTransfer);
  };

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
