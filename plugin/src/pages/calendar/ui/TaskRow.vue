<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { Platform } from "obsidian";
import TaskAction from "./TaskAction.vue";
import UiButton from "#/shared/ui/UiButton/index.vue";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import UiIcon from "#/shared/ui/UiIcon.vue";
import TaskMenu from "./TaskMenu.vue";
import { computed, inject, ref, watch } from "vue";
import { TaskText, PendingTask, pendingTasks, deferTaskAction } from "#/entities/task/index.js";
import TaskButtons from "./TaskButtons.vue";
import { useDragSource } from "./drag.js";

const props = defineProps({
  task: { type: Object, required: true },
  kind: { type: String, required: true },
  day: { type: String, default: null },   // the day it's in
  compact: { type: Boolean, default: false },
  tick: { type: Boolean, default: false },
  grouped: Boolean,
  sortable: Boolean,
  clip: Boolean,
});
const view = inject("calendar");
const pick = inject("pick", null);
const previewing = computed(() => !!pick?.previewDay?.value);
const actionable = computed(() => props.kind === "open" || props.kind === "done");
const box = computed(() =>
  !previewing.value && !props.compact && props.tick && actionable.value);
const live = computed(() => !props.compact && props.kind === "open");
const repeat = computed(() => props.kind === "ghost" ? "🔁 " : "");
const key = () => props.task.key;
const root = ref(null);
const pending = computed(() => pendingTasks.get(key()));
const completing = computed(() => pending.value?.completing ?? false);
watch(() => pending.value?.seconds, seconds => {
  // The vault refresh can remove this element after the countdown itself has cleared.
  if (seconds === 0 && completing.value && !view.ctx.shown.done && root.value)
    root.value.dataset.completedAt = String(Date.now());
}, { flush: "sync" });
const drags = computed(() => !Platform.isMobile && props.kind === "open"
  && !pendingTasks.has(key()));
const source = useDragSource(view, key, () => props.kind === "open" ? props.day : null);
const sort = inject("daySort", null);
const handle = computed(() => sort && props.sortable && live.value
  && !previewing.value && !pending.value);
const mark = computed(() => sort?.target?.to?.sourceKey === key()
  ? sort.target.after ? "after" : "before" : null);

function protectControls(event) {
  if (drags.value
    && event.target.closest("input, label, button:not(.ui-cal__grip), .ui-task__actions"))
    event.preventDefault();
}

function onTick() {
  const t = view.task(key());

  if (!t) return;
  const label = `${t.text} · ${tr("planning.tasks.completion")}`;

  deferTaskAction(key(), label, () => view.actions.tick(t),
    { completing: true });
}
</script>

<template>
  <div
    ref="root"
    :class="[
      'ui-cal__task',
      `ui-cal__task--${kind}`,
      mark && `ui-cal__task--drop-${mark}`,
      { 'ui-cal__task--moving': sort?.moving?.sourceKey === task.key },
    ]"
    :style="{
      '--area': task.color ?? undefined,
    }"
    :data-area="task.area"
    :draggable="drags ? 'true' : null"
    @dragstart="drags ? source.start($event) : $event.preventDefault()"
    @dragend="source.end"
    @pointerdown="protectControls"
    @keydown.esc="sort.cancel"
  >
    <PendingTask :task-key="kind === 'ghost' ? null : task.key">
      <UiButton
        v-if="handle"
        class="ui-cal__grip"
        kind="text"
        :title="tr('planning.calendar.sortTask', { name: task.text })"
        @pointerdown="Platform.isMobile && sort.start($event, view.task(key()))"
        @pointermove="sort.move"
        @pointerup="sort.end"
        @pointercancel="sort.cancel"
        @lostpointercapture="sort.cancel"
        @click.stop
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle
            v-for="y in [5, 12, 19]"
            :key="y"
            cx="12"
            :cy="y"
            r="2"
          />
        </svg>
      </UiButton>
      <TaskAction
        v-if="!grouped && Platform.isMobile && live && box"
        :title="tr('planning.calendar.completeTask')"
        :label="tr('common.status.done')"
        class="ui-task__primary"
        check
        :checked="completing"
        :disabled="completing"
        @run="onTick"
      />
      <label v-if="grouped && box" class="ui-cal__family-check">
        <input
          type="checkbox"
          class="task-list-item-checkbox"
          :aria-label="tr('planning.calendar.completeNamed', { name: task.text })"
          :checked="kind === 'done' || completing"
          :disabled="kind === 'done' || completing"
          :data-goal="task.goal || null"
          @click.prevent="onTick"
        >
      </label>
      <UiCheckbox
        v-else-if="grouped && kind !== 'skipped' && kind !== 'overdue'"
        static
        :mark="kind === 'done' ? '✅' : '☐'"
      />
      <div class="ui-task__content">
        <UiIcon v-if="kind === 'skipped' || kind === 'overdue'" :name="kind" />
        <template v-if="box && !grouped">
          <input
            v-if="kind === 'done'"
            type="checkbox"
            class="task-list-item-checkbox"
            :aria-label="tr('planning.calendar.doneFilter')"
            checked
            disabled
          >
          <input
            v-else
            :hidden="Platform.isMobile"
            type="checkbox"
            class="task-list-item-checkbox"
            :aria-label="tr('planning.calendar.doneFilter')"
            :data-goal="task.goal || null"
            :checked="completing"
            :disabled="completing"
            @click.prevent="onTick"
          >
        </template>{{ repeat }}<TaskText
          :task="task"
          :tip-if-clipped="grouped || compact || clip"
          hide-daytime
        />
      </div>
      <slot />
      <TaskMenu v-if="actionable && !task.archived && !previewing" :task="task">
        <TaskButtons
          v-if="kind === 'open'"
          :task="task"
          :can-pause="task.canPause"
        />
      </TaskMenu>
    </PendingTask>
  </div>
</template>
