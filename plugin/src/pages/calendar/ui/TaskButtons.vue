<script setup>
import TaskAction from "./TaskAction.vue";
import { inject } from "vue";
import { deferTaskAction } from "#/entities/task/index.js";
import { editTask } from "#/features/edit-task/index.js";

const props = defineProps({
  task: { type: Object, required: true },
  canPause: Boolean,
  editTitle: {
    type: String, default: "edit: difficulty, area, time, sticker, then text and dates",
  },
});
const view = inject("calendar");
const edit = () => {
  const t = view.task(props.task.key);

  if (t) return editTask(t);
};

function later(label, action) {
  const t = view.task(props.task.key);

  if (t) deferTaskAction(props.task.key, `${t.text} · ${label}`, () => action(t));
}
</script>

<template>
  <TaskAction
    v-if="task.canSkip"
    label="Skip"
    class="ui-task__btns-skip"
    title="skip this time"
    immediate
    @run="later('Пропуск', view.actions.skip)"
  >⏭</TaskAction>
  <TaskAction
    v-if="canPause"
    label="На паузу"
    title="Поставить повторяющуюся задачу на паузу"
    immediate
    @run="later('Пауза', view.actions.pauseOrResume)"
  >⏸</TaskAction>
  <TaskAction
    v-if="task.canUnplan"
    label="No date"
    class="ui-task__btns-unplan"
    title="remove date"
    immediate
    @run="later('Снятие даты', view.actions.unplan)"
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
  <TaskAction
    v-if="task.canArchive"
    label="В архив всю задачу"
    title="В архив всю задачу"
    immediate
    @run="later('В архив', view.actions.archive)"
  >🗃</TaskAction>
  <TaskAction
    label="Delete"
    immediate
    title="delete task"
    class="ui-task__btns-del"
    @run="later('Удаление', view.actions.remove)"
  >🗑</TaskAction>
</template>
