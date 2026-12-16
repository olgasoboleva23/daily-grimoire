<!-- A day's visible tasks grouped by time, followed by the counts of hidden tasks. -->
<script setup>
import { t as tr } from "#/shared/i18n/index.js";
import { computed, inject, provide } from "vue";
import { useDaySort } from "./drag.js";
import DayTask from "./DayTask.vue";
import DayMarks from "./DayMarks.vue";
import DaytimeArt from "./DaytimeArt.vue";
import DayTaskList from "./DayTaskList.vue";

const LABELS = {
  morning: tr("common.dates.morning"),
  day: tr("planning.calendar.daytime"),
  evening: tr("common.dates.evening"),
  any: tr("planning.calendar.noTime"),
};
const props = defineProps({
  day: { type: String, required: true },
  compact: { type: Boolean, default: false },
  clip: Boolean,
});
defineEmits(["pick"]);
const view = inject("calendar");
const sort = useDaySort(view, props);
provide("daySort", sort);
const parts = computed(() => view.ctx.model.dayParts(props.day, view.ctx.shown, !!sort.moving));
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
      :ref="el => sort.zone(group.time, el)"
      class="ui-cal__daytime"
      :class="{
        'ui-cal__daytime--empty': !group.roots.length,
        'ui-cal__daytime--over': sort.target?.time === group.time,
      }"
      :data-time="group.time"
      :aria-label="LABELS[group.time]"
      @dragover="sort.over($event, group.time)"
      @dragleave="sort.leave"
      @drop="sort.drop($event, group.time)"
    >
      <DaytimeArt v-if="group.time !== 'any'" :time="group.time" />
      <span v-if="!group.roots.length">{{ tr("planning.calendar.dropHere") }}</span>
      <DayTaskList>
        <DayTask
          v-for="entry in group.roots"
          :key="entry.t.sourceKey + entry.kind"
          :ref="vm => sort.row(entry, vm?.$el)"
          :entry="entry"
          :visible="group.visible"
          :day="day"
          :compact="compact"
          :clip="clip"
        />
      </DayTaskList>
    </section>
  </DayTaskList>
  <Teleport v-if="sort.touching" :to="view.calendarEl.value">
    <div
      class="ui-cal__drag-preview ui-row"
      aria-hidden="true"
      :style="{ transform: sort.offset, '--area': view.info(sort.moving).color }"
    >
      <span>{{ sort.moving.text }}</span>
    </div>
  </Teleport>
  <DayMarks
    :done="parts.done"
    :skipped="parts.skipped"
    :repeats="parts.repeats"
    @click="$emit('pick', day)"
  />
</template>
