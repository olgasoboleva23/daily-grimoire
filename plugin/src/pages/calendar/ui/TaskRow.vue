<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { Platform } from "obsidian";
import TaskAction from "./TaskAction.vue";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import UiIcon from "#/shared/ui/UiIcon.vue";
import TaskMenu from "./TaskMenu.vue";
import { computed, inject, ref, watch } from "vue";
import { TaskText, PendingTask, pendingTasks, deferTaskAction } from "#/entities/task/index.js";
import TaskButtons from "./TaskButtons.vue";
import { useDragSource, useReorder } from "./drag.js";

const props = defineProps({
  task: { type: Object, required: true },
  kind: { type: String, required: true },
  day: { type: String, default: null },   // the day it's in
  compact: { type: Boolean, default: false },
  tick: { type: Boolean, default: false },
  grouped: Boolean,
  clip: Boolean,
});
const view = inject("calendar");
const pick = inject("pick", null);
const movingTask = inject("movingTask", null);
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
const onto = useReorder(view, key, () => props.kind === "open" ? props.day : null);
const neighbours = computed(() => {
  if (!Platform.isMobile || props.kind !== "open" || !props.day) return {};
  const task = view.task(key());

  if (!task) return {};
  const { model, shown } = view.ctx;
  const targets = new Set(view.actions.reorderTargets(props.day, task));
  const rows = model.byDay[props.day].filter(entry =>
    (entry.t === task || targets.has(entry.t)) && !model.hiddenBy(entry, shown));
  const index = rows.findIndex(entry => entry.t === task);

  return index < 0 ? {} : { above: rows[index - 1]?.t, below: rows[index + 1]?.t };
});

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
    v-if="!previewing || kind !== 'open' || task.key !== movingTask?.key"
    ref="root"
    :class="[
      'ui-cal__task',
      `ui-cal__task--${kind}`,
      onto.mark && `ui-cal__task--drop-${onto.mark}`,
    ]"
    :style="{
      '--area': task.color ?? undefined,
    }"
    :data-area="task.area"
    :draggable="drags ? 'true' : null"
    @dragstart="drags ? source.start($event) : $event.preventDefault()"
    @dragend="source.end"
    @dragover="onto.over"
    @dragleave="onto.leave"
    @drop="onto.drop"
  >
    <PendingTask :task-key="kind === 'ghost' ? null : task.key">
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
        <TaskAction
          v-if="neighbours.above"
          :title="tr('planning.calendar.moveUp')"
          :label="tr('planning.calendar.moveUp')"
          @run="view.actions.reorder(view.task(key()), neighbours.above, false, day)"
        >↑</TaskAction>
        <TaskAction
          v-if="neighbours.below"
          :title="tr('planning.calendar.moveDown')"
          :label="tr('planning.calendar.moveDown')"
          @run="view.actions.reorder(view.task(key()), neighbours.below, true, day)"
        >↓</TaskAction>
        <TaskButtons
          v-if="kind === 'open'"
          :task="task"
          :can-pause="task.canPause"
        />
      </TaskMenu>
    </PendingTask>
  </div>
</template>
