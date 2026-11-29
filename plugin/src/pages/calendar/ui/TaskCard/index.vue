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
const gone = ref(false), picker = ref(null);
const added = ref(false), adding = ref(false);
const editTitle = computed(() => props.task.pool ? POOL_EDIT : undefined);
const pickDate = () => picker.value.showPicker();
const key = () => props.task.key;
const drag = useDragSource(view, key);

async function addOn(t, day) {
  if (adding.value) return;
  adding.value = true;
  try {
    added.value = !!await view.actions.fromPool(t, day, false);
  } finally {
    adding.value = false;
  }
}

function pickedDate(e) {
  const day = e.target.value, task = view.task(key());

  e.target.value = "";
  if (day && task) return addOn(task, day);
}

function addToday() {
  const t = view.task(key());

  if (t) return addOn(t, view.ctx.today);
}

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
    :class="['ui-task-card', { 'ui-task-card--paused': paused, 'ui-task-card--added': added }]"
    :style="{
      '--area': task.color ?? undefined,
    }"
    :data-area="task.area ?? undefined"
    :draggable="!Platform.isMobile && view.ctx.view === 'week'"
    @animationend.self="added = false"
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
    <TaskMenu>
      <template v-if="task.pool">
        <TaskAction
          label="Today"
          title="add to today"
          class="ui-task__primary"
          @run="addToday"
        >+📅</TaskAction>
        <TaskAction label="Pick date" title="Pick a date…" @run="pickDate">📅…</TaskAction>
        <input
          ref="picker"
          type="date"
          class="ui-task-card__date"
          tabindex="-1"
          aria-hidden="true"
          @change="pickedDate"
        >
      </template>
      <slot name="extra" />
      <TaskButtons :task="task" :edit-title="editTitle" @gone="gone = true" />
    </TaskMenu>
  </div>
</template>
