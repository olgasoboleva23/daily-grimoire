<script setup>
import { computed, inject, provide, ref, watch } from "vue";
import { Platform } from "obsidian";
import UiButton from "#/shared/ui/UiButton/index.vue";
import TaskAction from "./TaskAction.vue";

const props = defineProps({ task: { type: Object, required: true } });
const movingTask = inject("movingTask");
const open = ref(false), trigger = ref(null), panel = ref(null);
const moveLabel = computed(() => props.task.pool ? "Добавить на день…" : "Перенести на день…");

function close() {
  open.value = false;
}

function dismiss() {
  close();
  trigger.value.$el.focus({ preventScroll: true });
}

function outside(e) {
  const path = e.composedPath();

  if (!path.includes(trigger.value.$el) && !path.includes(panel.value)) close();
}

function positionMenu() {
  const menu = panel.value, button = trigger.value?.$el;

  if (!menu || !button) return;
  const win = button.ownerDocument.defaultView;
  const pane = button.closest(".ui-view__page")?.getBoundingClientRect();
  const rect = button.getBoundingClientRect();
  const left = Math.max(0, pane?.left ?? 0), top = Math.max(0, pane?.top ?? 0);
  const right = Math.min(win.innerWidth, pane?.right ?? win.innerWidth);
  const bottom = Math.min(win.innerHeight, pane?.bottom ?? win.innerHeight);
  const below = bottom - rect.bottom, above = rect.top - top;

  menu.style.maxWidth = Math.max(0, right - left) + "px";
  const opensUp = menu.scrollHeight + 2 * menu.clientTop > below && above > below;
  menu.toggleAttribute("data-above", opensUp);
  menu.style.maxHeight = Math.max(0, opensUp ? above : below) + "px";
  menu.style.left = Math.max(left, Math.min(rect.right, right) - menu.offsetWidth) + "px";
  menu.style.top = (opensUp ? rect.top - menu.offsetHeight : rect.bottom) + "px";
}

watch(open, (visible, _, cleanup) => {
  if (!visible) return;
  const doc = trigger.value.$el.ownerDocument;
  doc.addEventListener("pointerdown", outside, true);
  doc.addEventListener("focusin", outside, true);
  cleanup(() => {
    doc.removeEventListener("pointerdown", outside, true);
    doc.removeEventListener("focusin", outside, true);
  });
  if (!Platform.isMobile) {
    panel.value.showPopover?.();
    positionMenu();
    const root = trigger.value.$el.getRootNode();
    const win = doc.defaultView;
    root.addEventListener("scroll", positionMenu, true);
    win.addEventListener("resize", positionMenu);
    cleanup(() => {
      root.removeEventListener("scroll", positionMenu, true);
      win.removeEventListener("resize", positionMenu);
    });
    panel.value.querySelector("button")?.focus({ preventScroll: true });
  }
}, { flush: "post" });

function move() {
  movingTask.value = props.task;
}

provide("closeTaskMenu", dismiss);
</script>

<template>
  <UiButton
    ref="trigger"
    title="Действия с задачей"
    :tip="Platform.isMobile ? undefined : 'none'"
    class="ui-task__menu"
    :kind="Platform.isMobile ? 'round' : 'text'"
    :aria-expanded="open"
    @mousedown.left.prevent="$event.currentTarget.focus()"
    @click.stop="open = !open"
    @keydown.esc.stop="close"
  >
    <svg class="ui-task__menu-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="m10 2.7 7.3 7.3-7.3 7.3L2.7 10z" />
      <path class="ui-task__menu-dot" d="M10 10h.01" />
    </svg>
  </UiButton>
  <div
    v-if="open"
    ref="panel"
    class="ui-task__btns ui-task__actions"
    role="group"
    aria-label="Действия с задачей"
    :popover="Platform.isMobile ? undefined : 'manual'"
    @keydown.esc.stop.prevent="dismiss"
  >
    <TaskAction
      :title="moveLabel"
      :label="moveLabel"
      :immediate="!task.pool"
      @click.stop
      @run="move"
    >↪</TaskAction>
    <slot />
  </div>
</template>
