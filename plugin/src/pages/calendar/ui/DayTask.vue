<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, inject } from "vue";
import { TaskText } from "#/entities/task/index.js";
import TaskRow from "./TaskRow.vue";
import DayTaskList from "./DayTaskList.vue";

const props = defineProps({
  entry: { type: Object, required: true },
  visible: { type: Set, required: true },
  day: { type: String, required: true },
  compact: Boolean,
  clip: Boolean,
  child: Boolean,
});
const view = inject("calendar");
const pick = inject("pick", null);
const movingTask = inject("movingTask", null);
const task = computed(() => view.info(props.entry.t));
const hidden = computed(() => pick?.previewDay?.value && props.entry.kind === "open"
  && task.value.key === movingTask?.value?.key);
const children = computed(() => props.entry.children ?? []);
const family = computed(() => children.value.length > 0 || task.value.steps.length > 0);
const done = computed(() => children.value.filter(child => child.kind === "done").length);
const row = computed(() => ({
  task: task.value, kind: props.entry.kind, day: props.day,
  compact: props.compact, clip: props.clip, tick: !!view.ctx.TASKS,
  sortable: !props.child && view.ctx.model.canReorder(props.day, props.entry.t),
  grouped: props.child || family.value,
}));
</script>

<template>
  <TaskRow v-if="!hidden && !family" v-bind="row" />
  <section v-else-if="!hidden" class="ui-cal__family" :aria-label="task.text">
    <TaskRow v-bind="row">
      <span
        v-if="children.length"
        class="ui-cal__family-count"
        role="progressbar"
        :aria-label="tr('planning.calendar.completedSubtasks')"
        :aria-valuenow="done"
        :aria-valuemax="children.length"
      >
        {{ done }}/{{ children.length }}
        <span class="ui-cal__family-progress" aria-hidden="true">
          <i v-for="n in children.length" :key="n" :class="{ 'is-done': n <= done }" />
        </span>
      </span>
    </TaskRow>
    <DayTaskList>
      <div
        v-for="item in children.filter(c => visible.has(c))"
        :key="item.t.sourceKey + item.kind"
        class="ui-cal__branch"
      >
        <DayTask
          :entry="item"
          :visible="visible"
          :day="day"
          :compact="compact"
          child
        />
      </div>
    </DayTaskList>
    <div v-for="step in task.steps" :key="step.id" class="ui-cal__branch">
      <div class="ui-cal__task">
        <div class="ui-task__content">
          <TaskText :task="step" tip-if-clipped hide-daytime />
        </div>
      </div>
    </div>
  </section>
</template>
