<!-- A day's visible tasks grouped by time, followed by the counts of hidden tasks. -->
<script setup>
import { computed, inject } from "vue";
import TaskRow from "./TaskRow.vue";
import DayMarks from "./DayMarks.vue";
import DaytimeArt from "./DaytimeArt.vue";

const LABELS = { morning: "Morning", evening: "Evening", other: "No time" };
const props = defineProps({
  day: { type: String, required: true },
  compact: { type: Boolean, default: false },
  clip: Boolean,
});
defineEmits(["pick"]);
const view = inject("calendar");
const parts = computed(() => view.ctx.model.dayParts(props.day, view.ctx.shown));
const groups = computed(() => parts.value.groups.map(({ time, rows }) => ({
  time,
  rows: rows.map(({ t, kind, follows }) => {
    const info = view.info(t);

    return { key: `${info.key}|${kind}`, task: info, kind, after: !!follows };
  }),
})));
const tick = computed(() => !!view.ctx.TASKS);
</script>

<template>
  <section
    v-for="group in groups"
    :key="group.time"
    class="ui-cal__daytime"
    :data-time="group.time"
    :aria-label="LABELS[group.time]"
  >
    <DaytimeArt v-if="group.time !== 'other'" :time="group.time" />
    <TaskRow
      v-for="row in group.rows"
      :key="row.key"
      :task="row.task"
      :kind="row.kind"
      :day="day"
      :compact="compact"
      :clip="clip"
      :tick="tick"
      :after="row.after"
    />
  </section>
  <DayMarks
    :done="parts.done"
    :skipped="parts.skipped"
    :repeats="parts.repeats"
    @click="$emit('pick', day)"
  />
</template>
