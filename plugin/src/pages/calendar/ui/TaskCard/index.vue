<script setup>
import { Platform } from "obsidian";
import TaskAction from "../TaskAction.vue";
import TaskMenu from "../TaskMenu.vue";
import { computed, inject, ref } from "vue";
import { TaskText } from "#/entities/task/index.js";
import TaskButtons from "../TaskButtons.vue";
import { useDragSource } from "../drag.js";

const POOL_EDIT = "edit pool task";
const props = defineProps({
  task: { type: Object, required: true },
  meta: { type: String, default: "" },
  paused: { type: Boolean, default: false },   // Regulars: a paused 🔁 task, faded
});
const view = inject("calendar");
const gone = ref(false);
const editTitle = computed(() => props.task.pool ? POOL_EDIT : undefined);
const key = () => props.task.key;
const drag = useDragSource(view, key);

function complete() {
  const t = view.task(key());

  if (!t || !view.ctx.TASKS) return;
  gone.value = true;
  view.actions.tick(t);
}
</script>

<template>
  <div
    v-if="!gone"
    :class="['ui-task-card', { 'ui-task-card--paused': paused }]"
    :style="{
      '--area': task.color ?? undefined,
    }"
    :data-area="task.area ?? undefined"
    :draggable="!Platform.isMobile"
    @dragstart="drag.start"
    @dragend="drag.end"
  >
    <TaskAction
      v-if="Platform.isMobile && !task.pool && view.ctx.TASKS"
      title="complete task"
      label="Done"
      class="ui-task__primary"
      check
      @run="complete"
    />
    <div class="ui-task-card__text ui-task__content">
      <slot name="text"><TaskText :task="task" /></slot>
    </div>
    <div class="ui-task-card__meta ui-task__content"><slot name="meta">{{ meta }}</slot></div>
    <TaskMenu :task="task">
      <slot name="extra" />
      <TaskButtons :task="task" :edit-title="editTitle" @gone="gone = true" />
    </TaskMenu>
  </div>
</template>
