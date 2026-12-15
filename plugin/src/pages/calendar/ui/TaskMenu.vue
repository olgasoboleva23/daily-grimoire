<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { inject, onDeactivated, provide, ref, watch } from "vue";
import { Platform } from "obsidian";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiDrawer from "#/shared/ui/UiDrawer/index.vue";
import TaskAction from "./TaskAction.vue";

const props = defineProps({ task: { type: Object, required: true } });
defineEmits(["restore"]);
const view = inject("calendar");
const tabRoot = inject("tabRoot", null);
const mobile = Platform.isMobile;
const pick = inject("pick", null);
const open = ref(false), trigger = ref(null), panel = ref(null);
const firstButton = ref(null);

function close() {
  open.value = false;
}

function dismiss() {
  close();
  trigger.value.$el.focus({ preventScroll: true });
}

function outside(e) {
  const path = e.composedPath();

  const menu = mobile ? panel.value.$el : panel.value;

  if (!path.includes(trigger.value.$el) && !path.includes(menu)) close();
}

function positionMenu() {
  const menu = panel.value, button = trigger.value?.$el;

  if (!menu || !button) return;
  const win = button.ownerDocument.defaultView;
  const pane = view.page?.getBoundingClientRect();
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
  if (mobile) return;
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
  firstButton.value.$el.focus({ preventScroll: true });
}, { flush: "post" });

function move() {
  pick?.start(props.task);
}

onDeactivated(close);
provide("closeTaskMenu", dismiss);
</script>

<template>
  <UiButton
    ref="trigger"
    :title="tr('planning.calendar.taskActions')"
    :tip="mobile ? undefined : 'none'"
    class="ui-task__menu"
    :kind="mobile ? 'round' : 'text'"
    :aria-expanded="open"
    :aria-haspopup="mobile ? 'dialog' : undefined"
    @mousedown.left.prevent="$event.currentTarget.focus({ preventScroll: true })"
    @click.stop="open = !open"
    @keydown.esc.stop="close"
  >
    <svg class="ui-task__menu-icon" viewBox="0 0 20 20" aria-hidden="true">
      <path d="m10 2.7 7.3 7.3-7.3 7.3L2.7 10z" />
      <path class="ui-task__menu-dot" d="M10 10h.01" />
    </svg>
  </UiButton>
  <Teleport v-if="open" :to="tabRoot" :disabled="!mobile">
    <component
      :is="mobile ? UiDrawer : 'div'"
      ref="panel"
      class="ui-task__actions"
      :class="{ 'ui-menu__drawer': mobile }"
      v-bind="mobile
        ? { side: 'bottom', open, label: tr('planning.calendar.taskActions') }
        : { role: 'group', 'aria-label': tr('planning.calendar.taskActions'), popover: 'manual' }"
      @close="dismiss"
      @keydown.esc.stop.prevent="!mobile && dismiss()"
    >
      <TaskAction
        v-if="task.archived"
        ref="firstButton"
        :title="tr('planning.calendar.restore')"
        :label="tr('planning.calendar.restore')"
        @run="$emit('restore')"
      >↩</TaskAction>
      <TaskAction
        v-else
        ref="firstButton"
        :title="tr('planning.calendar.toCalendar')"
        :label="tr('planning.calendar.toCalendar')"
        @click.stop
        @run="move"
      >📅</TaskAction>
      <slot />
    </component>
  </Teleport>
</template>
