<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, inject } from "vue";
import { TaskText } from "#/entities/task/index.js";
import UiButton from "#/shared/ui/UiButton/index.vue";
import { PendingTask } from "#/entities/task/index.js";
import { calendarDate } from "../../lib/calendarDate.js";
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
const resumeTitle = tr("planning.calendar.resumeHint");
const model = computed(() => view.ctx.everything ?? view.ctx.model);
const when = computed(() => {
  const { date, plannedVariant } = props.task;

  const when = date ? calendarDate(date, { day: "numeric", month: "short" })
    : tr("planning.calendar.pausedMark");

  if (plannedVariant)
    return tr("planning.calendar.nextVariant", { variant: plannedVariant, date: when });
  return date ? tr("planning.calendar.nextDate", { date: when }) : when;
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
        <small v-if="parent">{{ tr("planning.calendar.compositeTask") }}</small>
      </div>
      <UiButton kind="chip" @click="view.actions.restore(task, pick)">
        {{ tr("planning.calendar.restoreTask") }}
      </UiButton>
      <UiButton kind="chip" @click="view.actions.removeForever(task)">
        {{ tr("planning.calendar.deleteForever") }}
      </UiButton>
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
      <small v-if="parent">{{ tr("planning.calendar.compositeTask") }}</small>
    </template>
    <template v-if="task.isRecurring" #meta>
      <span v-if="meta">{{ meta }} · </span>{{ ruleText(task.rule) }} ·
      <span :class="{ 'ui-cal__late': task.date && task.date < view.ctx.today }">{{ when }}</span>
      · {{ model.regularHistory(task) }}
    </template>
    <template v-if="task.isRecurring" #extra>
      <TaskAction
        :label="paused ? tr('planning.calendar.resume') : tr('planning.calendar.pause')"
        :title="paused ? resumeTitle : tr('planning.calendar.pauseDates')"
        :disabled="flipped.has(info.key)"
        @run="pause"
      >{{ paused ? "▶" : "⏸" }}</TaskAction>
    </template>
  </TaskCard>
</template>
