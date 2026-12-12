<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, inject } from "vue";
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
const children = computed(() => props.entry.children ?? []);
const done = computed(() => children.value.filter(child => child.kind === "done").length);
const row = computed(() => ({
  task: view.info(props.entry.t), kind: props.entry.kind, day: props.day,
  compact: props.compact, clip: props.clip, tick: !!view.ctx.TASKS,
  grouped: props.child || children.value.length > 0,
}));
</script>

<template>
  <section v-if="children.length" class="ui-cal__family" :aria-label="row.task.text">
    <TaskRow v-bind="row">
      <span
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
  </section>
  <TaskRow v-else v-bind="row" />
</template>
