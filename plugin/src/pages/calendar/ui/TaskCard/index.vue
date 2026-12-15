<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { Platform } from "obsidian";
import TaskAction from "../TaskAction.vue";
import TaskMenu from "../TaskMenu.vue";
import { computed, inject } from "vue";
import { TaskText, PendingTask, pendingTasks, deferTaskAction } from "#/entities/task/index.js";
import TaskButtons from "../TaskButtons.vue";
import { useDragSource } from "../drag.js";

const POOL_EDIT = tr("planning.calendar.editPoolTask");
const props = defineProps({
  task: { type: Object, required: true },
  meta: { type: String, default: "" },
  paused: { type: Boolean, default: false },   // Regulars: a paused 🔁 task, faded
});
const view = inject("calendar");
const editTitle = computed(() => props.task.pool ? POOL_EDIT : undefined);
const key = () => props.task.key;
const drag = useDragSource(view, key);

function complete() {
  const t = view.task(key());

  if (!t || !view.ctx.TASKS) return;
  const label = `${t.text} · ${tr("planning.tasks.completion")}`;

  deferTaskAction(key(), label, () => view.actions.tick(t));
}
</script>

<template>
  <div
    :class="['ui-task-card', { 'ui-task-card--paused': paused }]"
    :style="{
      '--area': task.color ?? undefined,
    }"
    :data-area="task.area ?? undefined"
    :draggable="!Platform.isMobile && !pendingTasks.has(key())"
    @dragstart="drag.start($event, true)"
    @dragend="drag.end"
  >
    <PendingTask :task-key="task.key">
      <TaskAction
        v-if="Platform.isMobile && !task.pool && view.ctx.TASKS"
        :title="tr('planning.calendar.completeTask')"
        :label="tr('common.status.done')"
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
        <TaskButtons panel :task="task" :edit-title="editTitle" />
      </TaskMenu>
    </PendingTask>
  </div>
</template>
