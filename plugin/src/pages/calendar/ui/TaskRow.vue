<script setup>
import { Platform } from "obsidian";
import TaskAction from "./TaskAction.vue";
import TaskMenu from "./TaskMenu.vue";
import { computed, inject, ref } from "vue";
import { TaskText } from "#/entities/task/index.js";
import TaskButtons from "./TaskButtons.vue";
import { useDragSource, useReorder } from "./drag.js";

const props = defineProps({
  task: { type: Object, required: true },
  kind: { type: String, required: true },
  day: { type: String, default: null },   // the day it's in
  compact: { type: Boolean, default: false },
  tick: { type: Boolean, default: false },
  after: { type: Boolean, default: false },
  clip: Boolean,
});
const view = inject("calendar");
const ticking = ref(false), done = ref(false), gone = ref(false), input = ref(null);
const box = computed(() => !props.compact && props.tick && props.kind !== "ghost");
const live = computed(() => !props.compact && props.kind === "open");
const repeat = computed(() => props.kind === "ghost" ? "🔁 " : "");
const key = () => props.task.key;
const drags = computed(() => !Platform.isMobile && props.kind === "open");
const source = useDragSource(view, key, () => props.kind === "open" ? props.day : null);
const onto = useReorder(view, key, () => props.kind === "open" ? props.day : null);

// ticked: written 2 s later (unticked in time: nothing); the wait is the tab's (view.waits), so a
// redraw doesn't drop it, and a closed tab does
function onTick(e) {
  ticking.value = e.target.checked;
  const t = e.target.checked && view.task(props.task.key);

  if (!t) return view.waits.cancel(props.task.key);
  if (Platform.isMobile) {
    done.value = true;
    return view.actions.tick(t);
  }

  view.waits.later(props.task.key, () => {
    done.value = true;
    view.actions.tick(t);
  }, 2000);
}
</script>

<template>
  <div
    v-if="!gone"
    :class="[
      'ui-cal__task',
      `ui-cal__task--${kind}`,
      onto.mark && `ui-cal__task--drop-${onto.mark}`,
      { 'ui-cal__task--ticking': ticking, 'ui-cal__task--done': done },
    ]"
    :style="{
      '--area': task.color ?? undefined,
    }"
    :data-area="task.area"
    :data-goal="task.goal || null"
    :draggable="drags ? 'true' : null"
    @dragstart="drags ? source.start($event) : $event.preventDefault()"
    @dragend="source.end"
    @dragover="onto.over"
    @dragleave="onto.leave"
    @drop="onto.drop"
  >
    <TaskAction
      v-if="Platform.isMobile && live && box && !done"
      title="complete task"
      label="Done"
      class="ui-task__primary"
      check
      @run="input.click()"
    />
    <div class="ui-task__content">
      <span v-if="after" class="ui-cal__after">↳</span>
      <template v-if="box">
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
          ref="input"
          :hidden="Platform.isMobile"
          type="checkbox"
          class="task-list-item-checkbox"
          aria-label="done"
          :disabled="done"
          @change="onTick"
        >
      </template>{{ repeat }}<TaskText
        :task="task"
        :tip-if-clipped="compact || clip"
        hide-daytime
      />
    </div>
    <TaskMenu v-if="kind !== 'ghost' && !task.archived" :task="task">
      <TaskButtons
        v-if="kind === 'open' && !done"
        :task="task"
        :can-pause="task.canPause"
        @gone="gone = true"
      />
    </TaskMenu>
  </div>
</template>
