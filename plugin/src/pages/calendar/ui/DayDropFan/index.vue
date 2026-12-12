<script setup>
import { calendarDate } from "../../lib/calendarDate.js";
import UiIcon from "#/shared/ui/UiIcon.vue";
import { computed, inject } from "vue";
import { useDropZone } from "../drag.js";
import { fanSize, sectorPath } from "../dayFan.js";

const view = inject("calendar");
const fan = computed(() => view.drag.fan);
const days = computed(() => {
  const { days: dates, today } = view.ctx;

  return dates.map((date, i) => {
    return {
      date, weekday: calendarDate(date, { weekday: "short" }).slice(0, 2),
      number: date.slice(8).replace(/^0/, ""), today: date === today,
      angle: fan.value.angles[i],
      done: date < today, zone: useDropZone(view, () => date),
    };
  });
});
</script>

<template>
  <svg
    class="ui-day-fan"
    :viewBox="`-${fanSize / 2} -${fanSize / 2} ${fanSize} ${fanSize}`"
    :style="{
      left: fan.x + 'px', top: fan.y + 'px', width: fan.size + 'px', height: fan.size + 'px',
    }"
  >
    <g
      v-for="d in days"
      :key="d.date"
      class="ui-day-fan__day"
      :class="{ 'ui-day-fan__day--over': d.zone.over, 'ui-day-fan__day--today': d.today }"
      :data-day="d.date"
      :transform="`rotate(${d.angle})`"
    >
      <path
        class="ui-day-fan__sector"
        :class="d.done ? 'ui-day-fan__done' : 'ui-day-fan__plan'"
        :d="sectorPath"
        @dragenter="d.zone.enter"
        @dragover="d.zone.enter"
        @dragleave="d.zone.leave"
        @drop="d.zone.drop"
      />
      <g
        class="ui-day-fan__label ui-day-fan__action"
        :transform="`translate(156 0) rotate(${-d.angle})`"
      >
        <foreignObject
          x="-9"
          y="-9"
          width="18"
          height="18"
        >
          <UiIcon v-if="d.done" name="done" />
          <span v-else>📅</span>
        </foreignObject>
      </g>
      <g class="ui-day-fan__label" :transform="`translate(111 0) rotate(${-d.angle})`">
        <circle class="ui-day-fan__disc" r="22" />
        <circle v-if="d.zone.over" class="ui-day-fan__ring" r="25" />
        <text y="-2">{{ d.weekday }}</text>
        <text class="ui-day-fan__number" y="14">{{ d.number }}</text>
      </g>
    </g>
  </svg>
</template>
