<script setup>
import { Platform } from "obsidian";
import MonthMoveButton from "./MonthMoveButton.vue";
import TaskAction from "./TaskAction.vue";
import { inject } from "vue";
import UiDeleteButton from "#/shared/ui/UiDeleteButton/index.vue";
import { editTask } from "#/features/edit-task/index.js";

const props = defineProps({
  task: { type: Object, required: true },
  editTitle: {
    type: String, default: "edit: difficulty, area, time, sticker, then text and dates",
  },
});
const emit = defineEmits(["gone"]);
const view = inject("calendar");
const edit = () => {
  const t = view.task(props.task.key);

  if (t) return editTask(t);
};

const skip = () => {
  const t = view.task(props.task.key);

  if (!t) return;
  emit("gone");
  view.actions.skip(t);
};

const unplan = () => {
  const t = view.task(props.task.key);

  if (!t) return;
  emit("gone");
  view.actions.unplan(t);
};

async function remove() {
  const t = view.task(props.task.key);

  if (!t) return;
  emit("gone");
  await view.actions.remove(t);
}
</script>

<template>
  <MonthMoveButton v-if="!Platform.isMobile && view.ctx.view === 'month'" :task="task" />
  <TaskAction
    v-if="task.canSkip"
    label="Skip"
    class="ui-task__btns-skip"
    title="skip this time"
    @run="skip"
  >⏭</TaskAction>
  <TaskAction
    v-if="Platform.isMobile && task.canUnplan"
    label="No date"
    class="ui-task__btns-unplan"
    title="remove date"
    @run="unplan"
  >↩</TaskAction>
  <TaskAction
    label="Edit"
    immediate
    class="ui-task__btns-edit"
    :title="editTitle"
    @run="edit"
  >
    <span class="ui-pencil">✏️</span>
  </TaskAction>
  <UiDeleteButton
    :label="Platform.isMobile ? 'Delete' : undefined"
    title="delete task"
    class="ui-task__btns-del"
    @delete="remove"
  />
</template>
