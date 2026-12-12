<script setup>
import { computed, inject } from "vue";
import { TaskText } from "#/entities/task/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { PendingTask } from "#/entities/task/index.js";
import { dm } from "#/shared/lib/dates.js";
import { ruleText } from "../../lib/calendar.js";
import TaskAction from "../TaskAction.vue";
import TaskCard from "../TaskCard/index.vue";

const props = defineProps({
  task: { type: Object, required: true }, meta: { type: String, default: "" },
});
const view = inject("calendar"), flipped = inject("flipped"), pick = inject("pick");
const info = computed(() => view.info(props.task));
const parent = computed(() => !!props.task.rec?.subtasks?.length);
const variants = computed(() => props.task.isRecurring && props.task.variants.length);
const paused = computed(() => flipped.has(info.value.key)
  ? !props.task.isPaused : props.task.isPaused);
const resumeTitle = "resume: from today, on the first day its rule allows";
const model = computed(() => view.ctx.everything ?? view.ctx.model);
const when = computed(() => {
  const { date, current_variant } = props.task;

  if (current_variant) return `next: ${current_variant} · ${date ? dm(date) : "⏸ paused"}`;
  return date ? `next ${dm(date)}` : "⏸ paused";
});
const pause = () => {
  const t = view.task(info.value.key);

  if (!t) return;
  flipped.add(info.value.key);
  view.actions.pauseOrResume(t, true);
};
</script>

<template>
  <div
    v-if="task.isArchived"
    class="ui-task-card ui-row ui-wrap ui-gap-m"
    :data-area="info.area"
    :style="{ '--area': info.color }"
  >
    <PendingTask :task-key="info.key">
      <div class="ui-task-card__text ui-task__content ui-grow">
        <TaskText :task="info" />
        <small v-if="parent">составная задача</small>
      </div>
      <UiButton kind="chip" @click="view.actions.restore(task, pick)">Вернуть из архива</UiButton>
    </PendingTask>
  </div>
  <TaskCard
    v-else
    :task="info"
    :meta="meta"
    :paused="task.isRecurring && paused"
  >
    <template #text>
      <TaskText :task="variants ? { ...info, text: task.name } : info" />
      <template v-if="variants"> · {{ task.variants.join(" ↔ ") }}</template>
      <small v-if="parent">составная задача</small>
    </template>
    <template v-if="task.isRecurring" #meta>
      <span v-if="meta">{{ meta }} · </span>{{ ruleText(task.rule) }} ·
      <span :class="{ 'ui-cal__late': task.date && task.date < view.ctx.today }">{{ when }}</span>
      · {{ model.regularHistory(task) }}
    </template>
    <template v-if="task.isRecurring" #extra>
      <TaskAction
        :label="paused ? 'Resume' : 'Pause'"
        :title="paused ? resumeTitle : 'pause: drop its dates'"
        :disabled="flipped.has(info.key)"
        @run="pause"
      >{{ paused ? "▶" : "⏸" }}</TaskAction>
    </template>
  </TaskCard>
</template>
