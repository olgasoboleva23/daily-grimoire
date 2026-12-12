<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import TaskAction from "./TaskAction.vue";
import { inject } from "vue";
import { deferTaskAction } from "#/entities/task/index.js";
import { editTask } from "#/features/edit-task/index.js";

const props = defineProps({
  task: { type: Object, required: true },
  canPause: Boolean,
  editTitle: {
    type: String, default: tr("planning.calendar.editTaskHint"),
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
    :label="tr('planning.calendar.skip')"
    :title="tr('planning.calendar.skipOnce')"
    @run="later(tr('planning.calendar.skipping'), view.actions.skip)"
  >⏭</TaskAction>
  <TaskAction
    v-if="canPause"
    :label="tr('planning.calendar.pauseTask')"
    :title="tr('planning.calendar.pauseRecurring')"
    @run="later(tr('planning.calendar.pausing'), view.actions.pauseOrResume)"
  >⏸</TaskAction>
  <TaskAction
    v-if="task.canUnplan"
    :label="tr('planning.calendar.noDate')"
    :title="tr('planning.calendar.removeDate')"
    @run="later(tr('planning.calendar.removingDate'), view.actions.unplan)"
  >↩</TaskAction>
  <TaskAction
    :label="tr('common.actions.edit')"
    :title="editTitle"
    @run="edit"
  >
    <span class="ui-pencil">✏️</span>
  </TaskAction>
  <TaskAction
    v-if="task.canArchive"
    :label="tr('planning.calendar.archiveTask')"
    :title="tr('planning.calendar.archiveTask')"
    @run="later(tr('planning.calendar.archiving'), view.actions.archive)"
  >🗃</TaskAction>
  <TaskAction
    :label="tr('common.actions.delete')"
    :title="tr('planning.calendar.deleteTask')"
    @run="later(tr('planning.calendar.deleting'), view.actions.remove)"
  >🗑</TaskAction>
</template>
