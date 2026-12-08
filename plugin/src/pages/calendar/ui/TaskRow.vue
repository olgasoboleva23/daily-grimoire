<script setup>
import { Platform } from "obsidian";
import TaskAction from "./TaskAction.vue";
import UiCheckbox from "#/shared/ui/UiCheckbox/index.vue";
import UiIcon from "#/shared/ui/UiIcon.vue";
import TaskMenu from "./TaskMenu.vue";
import { computed, inject } from "vue";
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
const drags = computed(() => !Platform.isMobile && props.kind === "open"
  && !pendingTasks.has(key()));
const source = useDragSource(view, key, () => props.kind === "open" ? props.day : null);
const onto = useReorder(view, key, () => props.kind === "open" ? props.day : null);

function onTick() {
  const t = view.task(key());

  if (t) deferTaskAction(key(), `${t.text} · Выполнение`, () => view.actions.tick(t));
}
</script>

<template>
  <div
    v-if="!previewing || kind !== 'open' || task.key !== movingTask?.key"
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
        title="complete task"
        label="Done"
        class="ui-task__primary"
        check
        @run="onTick"
      />
      <label v-if="grouped && box" class="ui-cal__family-check">
        <input
          type="checkbox"
          class="task-list-item-checkbox"
          :aria-label="`Выполнить: ${task.text}`"
          :checked="kind === 'done'"
          :disabled="kind === 'done'"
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
            aria-label="done"
            checked
            disabled
          >
          <input
            v-else
            :hidden="Platform.isMobile"
            type="checkbox"
            class="task-list-item-checkbox"
            aria-label="done"
            :data-goal="task.goal || null"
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
