<!-- A day's visible tasks grouped by time, followed by the counts of hidden tasks. -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, inject } from "vue";
import DayTask from "./DayTask.vue";
import DayMarks from "./DayMarks.vue";
import DaytimeArt from "./DaytimeArt.vue";
import DayTaskList from "./DayTaskList.vue";

const LABELS = {
  morning: tr("common.dates.morning"),
  evening: tr("common.dates.evening"),
  other: tr("planning.calendar.noTime"),
};
const props = defineProps({
  day: { type: String, required: true },
  compact: { type: Boolean, default: false },
  clip: Boolean,
});
defineEmits(["pick"]);
const view = inject("calendar");
const parts = computed(() => view.ctx.model.dayParts(props.day, view.ctx.shown));
const groups = computed(() => parts.value.groups.map(({ time, rows }) => {
  const visible = new Set(rows);

  return { time, visible, roots: rows.filter(row => !visible.has(row.follows)) };
}));
</script>

<template>
  <DayTaskList>
    <section
      v-for="group in groups"
      :key="group.time"
      class="ui-cal__daytime"
      :data-time="group.time"
      :aria-label="LABELS[group.time]"
    >
      <DaytimeArt v-if="group.time !== 'other'" :time="group.time" />
      <DayTaskList>
        <DayTask
          v-for="entry in group.roots"
          :key="entry.t.sourceKey + entry.kind"
          :entry="entry"
          :visible="group.visible"
          :day="day"
          :compact="compact"
          :clip="clip"
        />
      </DayTaskList>
    </section>
  </DayTaskList>
  <DayMarks
    :done="parts.done"
    :skipped="parts.skipped"
    :repeats="parts.repeats"
    @click="$emit('pick', day)"
  />
</template>
